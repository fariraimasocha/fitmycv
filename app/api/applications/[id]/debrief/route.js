import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { requirePremium } from "@/lib/paywall";
import { cleanDebrief, debriefStories } from "@/lib/debrief";
import Application from "@/models/Application";
import StoryBank from "@/models/StoryBank";
import { connectDB } from "@/utils/connect";

// Saves what a real interview asked to the story bank and leaves a note on
// the application's timeline. Behind the same paywall as both.
export async function POST(request, { params }) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const paywallResponse = requirePremium(session);
  if (paywallResponse) return paywallResponse;

  try {
    const rows = cleanDebrief(await request.json().catch(() => null));
    if (!rows.length) {
      return Response.json({ error: "Add at least one question you were asked." }, { status: 400 });
    }

    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) {
      return Response.json({ error: "This application no longer exists." }, { status: 404 });
    }

    await connectDB();
    const application = await Application.findOne({ _id: id, userId: session.user.id });
    if (!application) {
      return Response.json({ error: "This application no longer exists." }, { status: 404 });
    }

    const now = new Date();
    await StoryBank.findOneAndUpdate(
      { userId: session.user.id },
      { $push: { stories: { $each: debriefStories(rows, application, now) } } },
      { upsert: true }
    );

    application.statusHistory.push({
      kind: "note",
      date: now,
      note: `Interview debrief saved to your story bank. Questions: ${rows.length}`,
    });
    await application.save();

    return Response.json({ data: { saved: rows.length } }, { status: 201 });
  } catch (error) {
    console.error("Application debrief error:", error);
    return Response.json({ error: "Couldn't save your debrief. Try again." }, { status: 500 });
  }
}
