import { connectDB } from "@/utils/connect";
import { isCronRequest } from "@/lib/sign";
import User from "@/models/User";
import ReferenceCV from "@/models/ReferenceCV";
import JobDigestItem from "@/models/JobDigestItem";
import { buildQueries, scoreJob } from "@/lib/jsearch";
import { searchJobsForUser } from "@/lib/treg-pool";
import { buildJobDigestEmail } from "@/lib/job-digest-email";
import { sendEmail } from "@/lib/email";
import { getTopMatches } from "@/lib/matches";
import { weeklyMatchesMessage } from "@/lib/nurture-email";

const DEDUP_WINDOW_DAYS = 14;

export async function GET(request) {
  if (!isCronRequest(request)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  await connectDB();

  // Skip anyone who turned the digest off. $ne:false keeps users who never set prefs.
  const users = await User.find({
    isPremium: true,
    "jobPreferences.emailDigest": { $ne: false },
  })
    .select("email name jobPreferences")
    .lean();

  let processed = 0;
  let skipped = 0;
  const errors = [];

  const since = new Date(Date.now() - DEDUP_WINDOW_DAYS * 864e5);

  for (const user of users) {
    try {
      const cv = await ReferenceCV.findOne({ userId: user._id }).lean();
      const prefs = user.jobPreferences ?? {};
      const queries = buildQueries(cv, prefs);

      if (queries.length === 0) {
        skipped++;
        continue;
      }

      // treg first, JSearch when treg has no token, no rows or an error. The
      // treg rows are also upserted into the shared Job pool.
      const { results, errors: searchErrors } = await searchJobsForUser(cv, prefs);
      for (const searchError of searchErrors) {
        console.error(`Job digest search for ${user.email}:`, searchError);
      }

      // jobIds already emailed to this user inside the dedup window.
      const sent = await JobDigestItem.find({ userId: user._id, sentAt: { $gte: since } })
        .select("jobId")
        .lean();
      const sentIds = new Set(sent.map((d) => d.jobId));

      // Dedup within batch + against recently-sent, then rank by CV match.
      const seen = new Set();
      const jobs = results
        .flat()
        .filter((j) => {
          if (seen.has(j.id) || sentIds.has(j.id)) return false;
          seen.add(j.id);
          return true;
        })
        .sort((a, b) => scoreJob(cv, b) - scoreJob(cv, a))
        .slice(0, 10);

      if (jobs.length === 0) {
        skipped++;
        continue;
      }

      await sendEmail({
        to: user.email,
        subject: `Your daily job matches: ${new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" })}`,
        html: buildJobDigestEmail({
          userId: String(user._id),
          userName: user.name,
          jobs,
          queries,
        }),
      });

      // Record what we sent. Powers dedup and the email "Save" link.
      await JobDigestItem.insertMany(
        jobs.map((job) => ({ userId: user._id, jobId: job.id, job })),
        { ordered: false }
      ).catch(() => {}); // ignore duplicate-key races

      processed++;
    } catch (err) {
      console.error(`Job digest error for ${user.email}:`, err);
      errors.push({ email: user.email, error: err.message });
    }
  }

  const weekly = new Date().getUTCDay() === 1 ? await sendWeeklyFreeMatches(since) : null;

  return Response.json({ processed, skipped, errors, total: users.length, weekly });
}

const WEEK = 7 * 864e5;

// Mondays only: up to 3 jobs from the crawled pool, added in the last 7 days
// and matched to the CV, for free users with a main CV. Same lock as the board.
async function sendWeeklyFreeMatches(dedupSince) {
  const cvUserIds = await ReferenceCV.distinct("userId");
  const users = await User.find({
    _id: { $in: cvUserIds },
    isPremium: { $ne: true },
    marketingEmails: { $ne: false },
    $or: [{ weeklyMatchesSentAt: null }, { weeklyMatchesSentAt: { $lt: new Date(Date.now() - 6 * 864e5) } }],
  })
    .select("email name weeklyMatchesSentAt")
    .lean();

  let sent = 0;
  let skipped = 0;
  const errors = [];
  const weekAgo = new Date(Date.now() - WEEK);

  for (const user of users) {
    try {
      const recent = await JobDigestItem.find({ userId: user._id, sentAt: { $gte: dedupSince } })
        .select("jobId")
        .lean();
      const sentIds = new Set(recent.map((d) => d.jobId));
      const jobs = (await getTopMatches({ userId: user._id, isPremium: false, n: 10, since: weekAgo }))
        .filter((job) => job.isNew && !sentIds.has(job.id))
        .slice(0, 3);
      if (jobs.length === 0) {
        skipped++;
        continue;
      }
      const previous = user.weeklyMatchesSentAt ?? null;
      const claimed = await User.updateOne(
        { _id: user._id, weeklyMatchesSentAt: previous },
        { weeklyMatchesSentAt: new Date() },
      );
      if (claimed.modifiedCount === 0) continue;
      try {
        await sendEmail(weeklyMatchesMessage(user, jobs));
      } catch (err) {
        await User.updateOne({ _id: user._id }, { weeklyMatchesSentAt: previous });
        throw err;
      }
      await JobDigestItem.insertMany(
        jobs.map((job) => ({ userId: user._id, jobId: job.id, job })),
        { ordered: false },
      ).catch(() => {});
      sent++;
    } catch (err) {
      console.error(`Weekly matches error for ${user.email}:`, err);
      errors.push({ email: user.email, error: err.message });
    }
  }
  return { sent, skipped, errors, total: users.length };
}
