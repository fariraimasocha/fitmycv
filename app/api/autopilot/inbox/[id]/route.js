import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { requirePremium } from "@/lib/paywall";
import Application from "@/models/Application";
import InboxEvent from "@/models/InboxEvent";
import { connectDB } from "@/utils/connect";
import { applyInboxUpdate } from "@/lib/inbox-sync";

export async function POST(request, { params }) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const paywall = requirePremium(session);
  if (paywall) return paywall;

  try {
    await connectDB();
    const userId = session.user.id;
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) {
      return Response.json({ error: "That inbox update no longer exists." }, { status: 404 });
    }

    const event = await InboxEvent.findOne({ _id: id, userId });
    if (!event) {
      return Response.json({ error: "That inbox update no longer exists." }, { status: 404 });
    }

    const body = await request.json();

    if (body.action === "ignore") {
      event.state = "ignored";
      await event.save();
      return Response.json({ data: event.toObject() });
    }

    if (body.action !== "link") {
      return Response.json({ error: "Choose an action." }, { status: 400 });
    }
    if (!mongoose.isValidObjectId(body.applicationId)) {
      return Response.json({ error: "Choose an application to link it to." }, { status: 400 });
    }
    const application = await Application.findOne({
      _id: body.applicationId,
      userId,
    }).lean();
    if (!application) {
      return Response.json({ error: "That application no longer exists." }, { status: 404 });
    }

    const applied = await applyInboxUpdate({
      userId,
      application,
      kind: event.kind,
      subject: event.subject,
    });

    event.applicationId = application._id;
    event.state = "processed";
    event.appliedStatus = applied;
    event.note = applied ? "" : "Stage already up to date";
    await event.save();

    return Response.json({ data: event.toObject() });
  } catch (error) {
    console.error("Autopilot inbox POST error:", error);
    return Response.json({ error: "Couldn't update that inbox item. Try again." }, { status: 500 });
  }
}
