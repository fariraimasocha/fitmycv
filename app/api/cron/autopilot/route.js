import { connectDB } from "@/utils/connect";
import { isCronRequest } from "@/lib/sign";
import User from "@/models/User";
import { runAutopilotForUser } from "@/lib/autopilot";
import { settleStaleSubmits } from "@/lib/auto-submit";
import { runInboxSyncForUser } from "@/lib/inbox-sync";
import { readAutopilotSettings } from "@/lib/autopilot-rules";

// Once a day. Each user gets up to their own daily cap, inside one shared job
// budget so a single request never turns into dozens of model calls. Users
// rotate by lastRunAt, so a busy day for one is followed by a turn for another.
const MAX_USERS = 5;
const TOTAL_JOB_BUDGET = 10;

export async function GET(request) {
  if (!isCronRequest(request)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  await connectDB();
  await settleStaleSubmits().catch((error) => console.error("Submit settle error:", error));

  const users = await User.find({
    isPremium: true,
    "autopilot.enabled": true,
  })
    .select("name email autopilot marketingEmails")
    .sort({ "autopilot.lastRunAt": 1 })
    .limit(MAX_USERS)
    .lean();

  const totals = {
    users: users.length,
    processed: 0,
    needsReview: 0,
    prepared: 0,
    emailed: 0,
    failed: 0,
  };
  const errors = [];
  let budget = TOTAL_JOB_BUDGET;

  for (const user of users) {
    try {
      const inbox = await runInboxSyncForUser(user._id);
      totals.processed += inbox.processed ?? 0;
      totals.needsReview += inbox.needsReview ?? 0;
    } catch (error) {
      errors.push(`inbox ${user.email}: ${error?.message ?? error}`);
    }

    if (budget <= 0) continue;

    try {
      const settings = readAutopilotSettings(user.autopilot);
      const run = await runAutopilotForUser(user, {
        maxJobs: Math.max(1, Math.min(settings.dailyCap, budget)),
      });
      totals.prepared += run.prepared ?? 0;
      totals.emailed += run.emailed ?? 0;
      totals.failed += run.failed ?? 0;
      budget -= (run.prepared ?? 0) + (run.emailed ?? 0) + (run.failed ?? 0);
    } catch (error) {
      errors.push(`apply ${user.email}: ${error?.message ?? error}`);
    }
  }

  if (errors.length) console.error("Autopilot cron errors:", errors);
  return Response.json({ data: { ...totals, errors } });
}
