import { auth } from "@/lib/auth";
import { requirePremium } from "@/lib/paywall";
import Application from "@/models/Application";
import AutopilotEvent from "@/models/AutopilotEvent";
import InboxEvent from "@/models/InboxEvent";
import { connectDB } from "@/utils/connect";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const paywall = requirePremium(session);
  if (paywall) return paywall;

  try {
    await connectDB();
    const userId = session.user.id;

    const [events, inbox, applications] = await Promise.all([
      AutopilotEvent.find({ userId }).sort({ createdAt: -1 }).limit(30).lean(),
      InboxEvent.find({ userId, state: "needs_review" }).sort({ createdAt: -1 }).limit(30).lean(),
      Application.find({ userId, archived: { $ne: true } })
        .select("jobTitle jobCompany status")
        .sort({ updatedAt: -1 })
        .limit(200)
        .lean(),
    ]);

    return Response.json({ data: { events, inbox, applications } });
  } catch (error) {
    console.error("Autopilot activity GET error:", error);
    return Response.json({ error: "Couldn't load Autopilot activity. Refresh the page." }, { status: 500 });
  }
}
