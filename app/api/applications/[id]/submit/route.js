import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { startSubmit } from "@/lib/auto-submit";
import { submitAllowed } from "@/lib/auto-submit-rules";
import { requirePremium } from "@/lib/paywall";
import Application from "@/models/Application";
import TailoredCV from "@/models/TailoredCV";
import { buildCvPdf } from "@/lib/cv-pdf";
import { connectDB } from "@/utils/connect";

const REASONS = {
  missing: "This application no longer exists.",
  applied: "This application is already past Saved.",
  running: "Your application is already being sent.",
  confirmed: "This application was already sent.",
  already_applied: "The employer already has your application.",
  unconfirmed: "The last try may have gone through. Check your email before you apply again.",
  no_cv: "Tailor a CV for this job first.",
  unsupported: "We can't send this form yet. Open the posting to apply.",
  unanswered: "Answer and confirm every required question first.",
  file: "This form needs a file we don't have. Open the posting to apply.",
  cap: "Today's test limit is reached. Try again tomorrow, or apply yourself.",
};

/** The exact CV file a submit would upload, so the user approves what is sent. */
export async function GET(_request, { params }) {
  const session = await auth();
  if (!session?.user?.id) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const paywall = requirePremium(session);
  if (paywall) return paywall;

  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return Response.json({ error: REASONS.missing }, { status: 404 });
  try {
    await connectDB();
    const userId = session.user.id;
    const application = await Application.findOne({ _id: id, userId }).select("tailoredCVId").lean();
    const cv = application?.tailoredCVId && (await TailoredCV.findOne({ _id: application.tailoredCVId, userId }).lean());
    if (!cv) return Response.json({ error: REASONS.no_cv }, { status: 404 });
    return new Response(await buildCvPdf(cv), {
      headers: { "Content-Type": "application/pdf", "Content-Disposition": "inline", "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error("Submit CV preview error:", error);
    return Response.json({ error: "Couldn't open your CV. Try again." }, { status: 500 });
  }
}

// Sends a real application to a real employer. It only runs for people on the
// test list, and only with their approval in the request itself.
export async function POST(request, { params }) {
  const session = await auth();
  if (!session?.user?.id) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const paywall = requirePremium(session);
  if (paywall) return paywall;
  if (!submitAllowed(session.user)) return Response.json({ error: "Forbidden" }, { status: 403 });

  const { id } = await params;
  const body = await request.json().catch(() => ({}));
  if (body.approved !== true) {
    return Response.json({ error: "Approve your CV and answers first." }, { status: 400 });
  }
  if (!mongoose.isValidObjectId(id)) return Response.json({ error: REASONS.missing }, { status: 404 });

  try {
    await connectDB();
    const { blocker, submission } = await startSubmit({ userId: session.user.id, applicationId: id });
    if (blocker) return Response.json({ error: REASONS[blocker], code: blocker }, { status: 409 });
    return Response.json({ data: { state: submission.state } });
  } catch (error) {
    console.error("Auto submit error:", error);
    return Response.json({ error: "Couldn't start sending. Nothing was sent. Try again." }, { status: 500 });
  }
}
