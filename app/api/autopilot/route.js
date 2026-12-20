import { auth } from "@/lib/auth";
import { requirePremium } from "@/lib/paywall";
import AutopilotEvent from "@/models/AutopilotEvent";
import InboxEvent from "@/models/InboxEvent";
import ReferenceCV from "@/models/ReferenceCV";
import User from "@/models/User";
import { connectDB } from "@/utils/connect";
import { getGmailConnection, getGmailProfile } from "@/lib/gmail";
import { readAutopilotSettings, startOfUtcDay } from "@/lib/autopilot-rules";

const clamp = (value, min, max) => Math.min(max, Math.max(min, Math.round(Number(value))));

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
    const since = startOfUtcDay();

    const [user, hasCv, connection, prepared, emailed, needsReview] = await Promise.all([
      User.findById(userId).select("autopilot").lean(),
      ReferenceCV.exists({ userId }),
      getGmailConnection(userId),
      AutopilotEvent.countDocuments({ userId, kind: "prepared", createdAt: { $gte: since } }),
      AutopilotEvent.countDocuments({ userId, kind: "emailed", createdAt: { $gte: since } }),
      InboxEvent.countDocuments({ userId, state: "needs_review" }),
    ]);

    let email = null;
    if (connection.connected) {
      email = await getGmailProfile(userId).then((p) => p.email).catch(() => null);
    }

    return Response.json({
      data: {
        settings: readAutopilotSettings(user?.autopilot),
        gmail: { ...connection, email },
        hasCv: Boolean(hasCv),
        counts: { prepared, emailed, needsReview },
      },
    });
  } catch (error) {
    console.error("Autopilot GET error:", error);
    return Response.json({ error: "Couldn't load Autopilot. Refresh the page." }, { status: 500 });
  }
}

export async function PUT(request) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const paywall = requirePremium(session);
  if (paywall) return paywall;

  try {
    await connectDB();
    const userId = session.user.id;
    const body = await request.json();

    const user = await User.findById(userId).select("autopilot").lean();
    const next = readAutopilotSettings(user?.autopilot);

    if (typeof body.enabled === "boolean") next.enabled = body.enabled;
    if (body.mode !== undefined) {
      if (!["prepare", "email"].includes(body.mode)) {
        return Response.json({ error: "Choose a valid Autopilot mode." }, { status: 400 });
      }
      next.mode = body.mode;
    }
    if (body.minScore !== undefined) {
      const value = Number(body.minScore);
      if (!Number.isFinite(value)) {
        return Response.json({ error: "Choose a match score from 0 to 100." }, { status: 400 });
      }
      next.minScore = clamp(value, 0, 100);
    }
    if (body.dailyCap !== undefined) {
      const value = Number(body.dailyCap);
      if (!Number.isFinite(value)) {
        return Response.json({ error: "Choose 1 to 10 applications per day." }, { status: 400 });
      }
      next.dailyCap = clamp(value, 1, 10);
    }
    if (typeof body.hideHowItWorks === "boolean") next.hideHowItWorks = body.hideHowItWorks;
    if (Array.isArray(body.excludedCompanies)) {
      next.excludedCompanies = [...new Set(body.excludedCompanies.map((c) => String(c).trim().slice(0, 100)).filter(Boolean))].slice(0, 20);
    }

    if (next.enabled) {
      if (!(await ReferenceCV.exists({ userId }))) {
        return Response.json({ error: "Upload your CV first, then turn on Autopilot." }, { status: 400 });
      }
      if (next.mode === "email") {
        const gmail = await getGmailConnection(userId);
        if (!gmail.connected || !gmail.canSend) {
          return Response.json({ error: "Connect Gmail before Autopilot can send applications." }, { status: 400 });
        }
      }
    }

    await User.updateOne({ _id: userId }, { $set: { autopilot: next } });
    return Response.json({ data: next });
  } catch (error) {
    console.error("Autopilot PUT error:", error);
    return Response.json({ error: "Couldn't save Autopilot settings. Try again." }, { status: 500 });
  }
}
