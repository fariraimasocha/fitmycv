// Server-side treg glue: writes treg rows into the shared Job pool and reads
// the pool back for the CV match card. The pure client lives in lib/treg.js.
//
// One paid treg fetch is stored once and then serves the board, matches, saved
// jobs, digest and every user, which is why results are upserted here instead
// of being paid for on each page view.

import Job from "@/models/Job";
import { MAX_DESCRIPTION_CHARS, categorise, countryFrom } from "@/lib/job-crawler";
import { buildQueries, searchJobs } from "@/lib/jsearch";
import {
  searchJobsForCV,
  searchTregJobs,
  toDigestRow,
  tregEnabled,
} from "@/lib/treg";

// On-demand fetches reuse the pool for this long. The cron and the digest also
// write treg rows, so most visits never trigger a paid call.
const POOL_FRESH_HOURS = 6;

function jobFromTregRow(row) {
  const country = countryFrom(null, row.location);
  return {
    url: row.url,
    title: row.title,
    company: row.company,
    companySlug: row.companySlug,
    source: "treg",
    category: categorise(row.title),
    snippet: row.snippet,
    ...(row.description ? { description: row.description.slice(0, MAX_DESCRIPTION_CHARS) } : {}),
    ...(country ? { country } : {}),
    ...(row.remote === null ? {} : { remote: row.remote }),
    ...(row.location ? { location: row.location } : {}),
    ...(row.salary ? { salary: row.salary } : {}),
    ...(row.employmentType ? { employmentType: row.employmentType } : {}),
    ...(row.postedAt ? { postedAt: row.postedAt } : {}),
  };
}

// Upsert on url, same rules as the crawl: a known posting keeps its original
// crawledAt so the 30-day TTL still measures from first sighting, and fields a
// provider omitted are never written as null over what we already have.
export async function upsertTregJobs(rows) {
  const byUrl = new Map();
  for (const row of rows ?? []) {
    const job = jobFromTregRow(row);
    if (job.url && job.title && job.company) byUrl.set(job.url, job);
  }
  const jobs = [...byUrl.values()];
  if (jobs.length === 0) return { upserted: 0, matched: 0 };

  const result = await Job.bulkWrite(
    jobs.map((job) => {
      const { url, ...set } = job;
      return {
        updateOne: {
          filter: { url },
          update: {
            $set: set,
            $setOnInsert: {
              url,
              crawledAt: new Date(),
              ...(job.postedAt ? {} : { postedAt: null }),
            },
          },
          upsert: true,
        },
      };
    }),
    { ordered: false }
  );

  return {
    upserted: result.upsertedCount ?? 0,
    matched: result.matchedCount ?? 0,
  };
}

export async function tregPoolIsFresh(hours = POOL_FRESH_HOURS) {
  const newest = await Job.findOne({ source: "treg" })
    .sort({ crawledAt: -1 })
    .select("crawledAt")
    .lean();
  return Boolean(
    newest && Date.now() - new Date(newest.crawledAt).getTime() < hours * 3600e3
  );
}

// Best effort by contract: no token, an API error or a thin result must never
// break the page or the cron that called it. Returns the rows it fetched so a
// caller can rank them without paying for a second search.
export async function ensureTregPool({ cv, prefs, force = false } = {}) {
  if (!tregEnabled() || !cv) return { rows: [], skipped: "unavailable" };
  try {
    if (!force && (await tregPoolIsFresh())) return { rows: [], skipped: "fresh" };
    const { jobs, errors, queries } = await searchJobsForCV(cv, prefs);
    const stored = await upsertTregJobs(jobs);
    for (const error of errors) console.warn("treg search:", error);
    return { rows: jobs, queries, errors, ...stored };
  } catch (error) {
    console.warn("treg pool refresh failed:", error);
    return { rows: [], skipped: "error", error: error?.message ?? String(error) };
  }
}

// The cron pass: fixed role queries, no user CV needed. Small on purpose.
// companies.jobs.search bills per row, so a handful of roles, ten rows and a
// per-call cap keep a crawl in cents.
export async function crawlTregJobs({
  roles,
  limit = 10,
  maxCostUsd,
} = {}) {
  if (!tregEnabled()) return { skipped: "no-token" };
  const titles = (roles ?? ["software engineer", "product designer", "data analyst", "product manager"]).slice(0, 4);
  const rows = [];
  const errors = [];
  for (const title of titles) {
    try {
      rows.push(
        ...(await searchTregJobs({ title, remote: true, limit, maxCostUsd }))
      );
    } catch (error) {
      errors.push(`${title}: ${error?.message ?? error}`);
    }
  }
  const stored = await upsertTregJobs(rows);
  return { fetched: rows.length, errors, ...stored };
}

// The digest's search: treg first for this user's queries, JSearch when treg
// has no token, returns nothing or fails. Treg rows also feed the shared pool.
export async function searchJobsForUser(cv, prefs) {
  const queries = buildQueries(cv, prefs);
  if (queries.length === 0) return { queries, results: [], errors: [] };

  const jsearchOptions = {
    date_posted: "week",
    remote_jobs_only: prefs?.remoteOnly !== false,
    country: prefs?.country || "us",
  };

  const errors = [];
  const pooled = [];

  const results = await Promise.all(
    queries.map(async (title) => {
      if (tregEnabled()) {
        try {
          const rows = await searchTregJobs({
            title,
            country: prefs?.country,
            remote: prefs?.remoteOnly !== false,
            limit: 10,
          });
          if (rows.length) {
            pooled.push(...rows);
            return rows.map(toDigestRow);
          }
        } catch (error) {
          errors.push(`${title}: ${error?.message ?? error}`);
        }
      }
      try {
        return await searchJobs(title, jsearchOptions);
      } catch (error) {
        errors.push(`${title}: ${error?.message ?? error}`);
        return [];
      }
    })
  );

  if (pooled.length) {
    await upsertTregJobs(pooled).catch((error) =>
      errors.push(`pool: ${error?.message ?? error}`)
    );
  }

  return { queries, results, errors };
}
