import { auth } from "@/lib/auth";
import { requirePremium } from "@/lib/paywall";
import User from "@/models/User";
import { connectDB } from "@/utils/connect";
import { runAutopilotForUser } from "@/lib/autopilot";
import { runInboxSyncForUser } from "@/lib/inbox-sync";
import { groqRateLimited, tooManyRequests } from "@/lib/rate-limit";

// Manual run. One job per press and one inbox page, so the request stays short
// and the hourly cron does the rest.
export async function POST() {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const paywall = requirePremium(session);
  if (paywall) return paywall;
  if (await groqRateLimited(session.user.id)) return tooManyRequests();

  try {
    await connectDB();
    const userId = session.user.id;

    const user = await User.findById(userId).select("name email autopilot marketingEmails").lean();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

    if (user.autopilot?.lastRunAt && Date.now() - new Date(user.autopilot.lastRunAt).getTime() < 120_000) {
      return Response.json(
        { error: "Autopilot ran a moment ago. Give it a minute before running it again." },
        { status: 429 }
      );
    }

    const inbox = await runInboxSyncForUser(userId).catch((error) => {
      console.error("Manual inbox sync error:", error);
      return { error: "Inbox sync failed" };
    });
    const run = await runAutopilotForUser(user, { maxJobs: 1 }).catch((error) => {
      console.error("Manual autopilot error:", error);
      return { error: "Autopilot run failed" };
    });

    return Response.json({ data: { inbox, run } });
  } catch (error) {
    console.error("Autopilot run error:", error);
    return Response.json({ error: "Couldn't run Autopilot. Try again." }, { status: 500 });
  }
}
