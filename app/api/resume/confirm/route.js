import { auth } from "@/lib/auth";
import { connectDB } from "@/utils/connect";
import ReferenceCV from "@/models/ReferenceCV";
import { applyConfirmation, readAnswer, MAX_CONFIRMATIONS } from "@/lib/cv-confirm";

// Saves the user's answer to "the posting asks for this, have you done it?".
// A yes goes onto the reference CV, so every later CV can use it.
// Body: { term, answer: "yes" | "no", workIndex?, line? }.
export async function POST(request) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json().catch(() => null);

    await connectDB();
    const cv = await ReferenceCV.findOne({ userId: session.user.id });
    if (!cv) return Response.json({ error: "Upload your CV first." }, { status: 404 });

    const answer = readAnswer(body, cv.work.length);
    if (answer.error) return Response.json({ error: answer.error }, { status: 400 });

    if (answer.answer === "yes") {
      const next = applyConfirmation(cv.toObject(), answer);
      cv.skills = next.skills;
      cv.work = next.work;
    }

    const same = (c) => c.term?.trim().toLowerCase() === answer.term.toLowerCase();
    cv.confirmations = [
      ...cv.confirmations.filter((c) => !same(c)),
      {
        term: answer.term,
        answer: answer.answer,
        company: answer.workIndex === null ? "" : cv.work[answer.workIndex]?.company || "",
        line: answer.line,
        at: new Date(),
      },
    ].slice(-MAX_CONFIRMATIONS);

    await cv.save();
    return Response.json({ data: cv.toObject() });
  } catch (error) {
    console.error("CV confirm error:", error);
    return Response.json({ error: "Couldn't save your answer. Try again." }, { status: 500 });
  }
}
