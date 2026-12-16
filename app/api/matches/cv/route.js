import { auth } from "@/lib/auth";
import { connectDB } from "@/utils/connect";
import { getCvMatches } from "@/lib/matches";

// Jobs ranked against the uploaded CV, with the skills that matched and the
// ones that did not. Same paywall as the board: free viewers get the role and
// fit, no company or apply link.
export async function GET(request) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const n = Math.min(12, Math.max(1, Number.parseInt(searchParams.get("n") ?? "6", 10) || 6));

  try {
    await connectDB();
    const { jobs, needsCv } = await getCvMatches({
      userId: session.user.id,
      isPremium: Boolean(session.user.isPremium),
      n,
    });
    return Response.json({ data: jobs, needsCv });
  } catch (error) {
    console.error("CV matches GET error:", error);
    return Response.json({ error: "Couldn't load matching jobs. Refresh the page." }, { status: 500 });
  }
}
