import { auth } from "@/lib/auth";
import { connectDB } from "@/utils/connect";
import ReferenceCV from "@/models/ReferenceCV";
import { applyConfirmation, readAnswer, MAX_CONFIRMATIONS } from "@/lib/cv-confirm";

// Saves the user's answer to "the posting asks for this, have you done it?".
// A yes goes onto the reference CV, so every later CV can use it.
// Body: { term, answer: "yes" | "no", workIndex?, line? }, or { answers: [...] }
// to save a whole tick list in one write.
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

    const list = Array.isArray(body?.answers) ? body.answers.slice(0, MAX_CONFIRMATIONS) : [body];
    const answers = list.map((item) => readAnswer(item, cv.work.length));
    const bad = answers.find((answer) => answer.error);
    if (bad || !answers.length) return Response.json({ error: bad?.error || "Choose one of the listed skills." }, { status: 400 });

    const yes = answers.filter((answer) => answer.answer === "yes");
    if (yes.length) {
      const next = yes.reduce(applyConfirmation, cv.toObject());
      cv.skills = next.skills;
      cv.work = next.work;
    }

    const at = new Date();
    const terms = new Set(answers.map((answer) => answer.term.toLowerCase()));
    cv.confirmations = [
      ...cv.confirmations.filter((c) => !terms.has(c.term?.trim().toLowerCase())),
      ...answers.map((answer) => ({
        term: answer.term,
        answer: answer.answer,
        company: answer.workIndex === null ? "" : cv.work[answer.workIndex]?.company || "",
        line: answer.line,
        at,
      })),
    ].slice(-MAX_CONFIRMATIONS);

    await cv.save();
    return Response.json({ data: cv.toObject() });
  } catch (error) {
    console.error("CV confirm error:", error);
    return Response.json({ error: "Couldn't save your answer. Try again." }, { status: 500 });
  }
}
