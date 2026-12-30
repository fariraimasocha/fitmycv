import { auth } from "@/lib/auth";
import { connectDB } from "@/utils/connect";
import { atsReport } from "@/lib/ats/score";
import { tailoredForViewer } from "@/lib/tailored-preview";
import { groqRateLimited, tooManyRequests } from "@/lib/rate-limit";
import { TailorError, tailorCvForUser } from "@/lib/tailor";

// The CV text cap on /api/resume/upload is 50k, and its parsed JSON plus the
// job fits well inside this. Anything bigger is not a real CV and job.
const MAX_INPUT_CHARS = 100_000;

export async function POST(request) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (await groqRateLimited(session.user.id)) return tooManyRequests();

  try {
    const { referenceCV, jobData, jobUrl, matchScore, matchGrade, replaceId } = await request.json();

    if (!referenceCV || !jobData) {
      return Response.json(
        { error: "Upload your CV and add a job first." },
        { status: 400 },
      );
    }
    if (JSON.stringify({ referenceCV, jobData }).length > MAX_INPUT_CHARS) {
      return Response.json(
        { error: "Your CV and job description are too long. Shorten them and try again." },
        { status: 413 },
      );
    }

    await connectDB();

    let result;
    try {
      result = await tailorCvForUser({
        userId: session.user.id,
        referenceCV,
        jobData,
        jobUrl,
        matchScore,
        matchGrade,
        replaceId: typeof replaceId === "string" ? replaceId : undefined,
      });
    } catch (error) {
      if (error instanceof TailorError) {
        return Response.json({ error: error.message }, { status: 502 });
      }
      throw error;
    }

    const { tailoredCV, coverLetter, keywordsInjected, droppedSkills, rewrite } = result;
    const visible = tailoredForViewer(session, { ...tailoredCV, coverLetter });
    const { coverLetter: visibleLetter, locked, ...visibleCV } = visible;
    return Response.json({
      data: {
        savedId: result.saved._id,
        tailoredCV: visibleCV,
        coverLetter: visibleLetter,
        keywordsInjected,
        // Skills the model added that the CV never claimed, so the page can say
        // what was removed instead of hiding it.
        droppedSkills,
        // Counted by comparing the two CVs: { total, rewritten }.
        rewrite,
        // Scored on the full CV, so free users see the real number.
        atsScore: atsReport(tailoredCV, jobData),
        locked: Boolean(locked),
      },
    });
  } catch (error) {
    console.error("Tailor error:", error);
    return Response.json({ error: "Couldn't tailor your CV. Try again in a moment." }, { status: 500 });
  }
}
