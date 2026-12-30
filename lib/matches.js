import Job from "@/models/Job";
import User from "@/models/User";
import ReferenceCV from "@/models/ReferenceCV";
import TailoredCV from "@/models/TailoredCV";
import Application from "@/models/Application";
import MatchCache from "@/models/MatchCache";
import { buildQueries, scoreJob } from "@/lib/jsearch";
import { publicJob } from "@/lib/job-crawler";
import { escapeRegex, startOfWeek, titleTerms } from "@/lib/match-terms";
import { rankTregJobs } from "@/lib/treg";
import { ensureTregPool } from "@/lib/treg-pool";

// Which stored jobs a user could take: remote ones, plus on-site ones in their
// country when they did not ask for remote only. An on-site job whose country
// the feed never named is left out rather than guessed at.
function poolFilter(terms, prefs) {
  const remote = { remote: { $ne: false } };
  const country = String(prefs?.country ?? "").toLowerCase();
  return {
    title: { $regex: terms.map(escapeRegex).join("|"), $options: "i" },
    crawledAt: { $gte: new Date(Date.now() - 14 * 864e5) },
    ...(prefs?.remoteOnly === false && country ? { $or: [remote, { country }] } : remote),
  };
}

// ponytail: regex over recent titles, then scoreJob in memory over at most 400
// rows. Fine for the current pool; swap for a text index or embeddings if the
// pool or the user count outgrows it.
export async function getTopMatches({ userId, isPremium, n = 3, exclude = [], since = null }) {
  const [cv, user, tailored] = await Promise.all([
    ReferenceCV.findOne({ userId }).lean(),
    User.findById(userId).select("jobPreferences").lean(),
    TailoredCV.find({ userId }).select("jobUrl").lean(),
  ]);
  if (!cv) return [];

  const terms = titleTerms(buildQueries(cv, user?.jobPreferences));
  if (terms.length === 0) return [];

  // Fill the shared pool from treg first. Throttled inside and best effort, so
  // a missing token or a treg error just leaves the pool as it was.
  await ensureTregPool({ cv, prefs: user?.jobPreferences });

  const skip = new Set([...exclude, ...tailored.map((t) => t.jobUrl)].filter(Boolean));
  const docs = await Job.find(poolFilter(terms, user?.jobPreferences))
    .select("-description")
    .sort({ crawledAt: -1 })
    .limit(400)
    .lean();

  return docs
    .filter((doc) => !skip.has(doc.url))
    .map((doc) => ({ doc, fit: scoreJob(cv, { title: doc.title, highlights: { s: [doc.snippet ?? ""] } }) }))
    .filter(({ fit }) => fit > 0)
    .sort((a, b) => b.fit - a.fit || b.doc.crawledAt - a.doc.crawledAt)
    .slice(0, n)
    .map(({ doc, fit }) => ({
      ...publicJob(doc, isPremium),
      fit,
      isNew: Boolean(since && doc.crawledAt > since),
    }));
}

const MATCH_CACHE_MS = 864e5;
const CANDIDATES = 20;

function sameTime(a, b) {
  if (!a || !b) return !a && !b;
  return new Date(a).getTime() === new Date(b).getTime();
}

// One cache entry per ranked job: public-safe fields plus why it matched.
function matchSnapshot(row, match) {
  return {
    id: row.id ?? row.url,
    title: row.title,
    company: row.company,
    companySlug: row.companySlug,
    url: row.url,
    location: row.location ?? null,
    salary: row.salary ?? null,
    remote: row.remote ?? true,
    employmentType: row.employmentType ?? null,
    snippet: row.snippet ?? "",
    postedAt: row.postedAt ?? null,
    crawledAt: row.crawledAt ?? null,
    fit: match.fit,
    basis: match.basis,
    matched: match.matched,
    missing: match.missing,
  };
}

// The pool as candidate rows, shaped like a normalized treg row so one ranker
// handles both.
async function poolCandidates(cv, prefs, limit = 200) {
  const terms = titleTerms(buildQueries(cv, prefs));
  if (terms.length === 0) return [];
  const docs = await Job.find(poolFilter(terms, prefs))
    .sort({ crawledAt: -1 })
    .limit(limit)
    .lean();
  return docs.map((doc) => ({
    id: String(doc._id),
    title: doc.title,
    company: doc.company,
    companySlug: doc.companySlug,
    url: doc.url,
    location: doc.location,
    salary: doc.salary,
    remote: doc.remote,
    employmentType: doc.employmentType,
    snippet: doc.snippet,
    description: doc.description || doc.snippet,
    postedAt: doc.postedAt,
    crawledAt: doc.crawledAt,
  }));
}

// Jobs ranked against the uploaded CV, with fit and the skills behind it.
// Cached per user for a day and invalidated by a CV edit, so the page reload
// costs no treg call and no scoring pass.
export async function getCvMatches({ userId, isPremium, n = 6 }) {
  const [cv, user] = await Promise.all([
    ReferenceCV.findOne({ userId }).lean(),
    User.findById(userId).select("jobPreferences").lean(),
  ]);
  if (!cv) return { needsCv: true, jobs: [] };

  const cvUpdatedAt = cv.updatedAt ?? cv.createdAt ?? null;
  const cached = await MatchCache.findOne({ userId }).lean();
  const cacheValid =
    cached &&
    Date.now() - new Date(cached.cachedAt).getTime() < MATCH_CACHE_MS &&
    sameTime(cached.cvUpdatedAt, cvUpdatedAt);

  let jobs = cached?.jobs ?? [];
  if (!cacheValid) {
    const prefs = user?.jobPreferences ?? {};
    const refresh = await ensureTregPool({ cv, prefs });
    // The ranker drops repeated URLs, so a job in both lists counts once.
    const candidates = [...(refresh.rows ?? []), ...(await poolCandidates(cv, prefs))];
    jobs = rankTregJobs(cv, candidates, CANDIDATES)
      .filter((entry) => entry.fit > 0)
      .map((entry) => matchSnapshot(entry.row, entry));
    await MatchCache.updateOne(
      { userId },
      { $set: { cvUpdatedAt, jobs, cachedAt: new Date() } },
      { upsert: true }
    ).catch(() => {});
  }

  return {
    needsCv: false,
    jobs: jobs.slice(0, n).map((job) => ({
      ...publicJob(job, isPremium),
      fit: job.fit,
      basis: job.basis,
      matched: job.matched ?? [],
      missing: job.missing ?? [],
    })),
  };
}

export async function getWeeklyProgress(userId) {
  const [user, applied] = await Promise.all([
    User.findById(userId).select("weeklyGoal").lean(),
    Application.countDocuments({ userId, appliedAt: { $gte: startOfWeek() } }),
  ]);
  return { goal: user?.weeklyGoal ?? 5, applied };
}

// Called by the dashboard home. Returns the visit before this one, which is
// what "New since your last visit" compares against.
export async function touchLastActive(userId) {
  const user = await User.findById(userId).select("lastActiveAt previousActiveAt").lean();
  const last = user?.lastActiveAt ?? null;
  if (!last || Date.now() - new Date(last) > 12 * 3600e3) {
    await User.updateOne({ _id: userId }, { lastActiveAt: new Date(), previousActiveAt: last });
    return last;
  }
  return user?.previousActiveAt ?? null;
}
