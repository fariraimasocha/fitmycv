import { auth } from "@/lib/auth";
import { requirePremium } from "@/lib/paywall";
import { cleanFormAnswers } from "@/lib/form-answers";
import User from "@/models/User";
import { connectDB } from "@/utils/connect";

// The saved answers live in the submission pack, which is part of the
// applications board, so they sit behind the same paywall.
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const paywall = requirePremium(session);
  if (paywall) return paywall;

  try {
    await connectDB();
    const user = await User.findById(session.user.id).select("formAnswers").lean();
    return Response.json({ data: cleanFormAnswers(user?.formAnswers) });
  } catch (error) {
    console.error("Form answers GET error:", error);
    return Response.json({ error: "Couldn't load your saved answers. Refresh the page." }, { status: 500 });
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
    const formAnswers = cleanFormAnswers(await request.json().catch(() => null));
    await connectDB();
    await User.findByIdAndUpdate(session.user.id, { $set: { formAnswers } });
    return Response.json({ data: formAnswers });
  } catch (error) {
    console.error("Form answers PUT error:", error);
    return Response.json({ error: "Couldn't save your answer. Try again." }, { status: 500 });
  }
}
