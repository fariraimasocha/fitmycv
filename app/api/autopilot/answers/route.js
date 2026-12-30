import { auth } from "@/lib/auth";
import { requirePremium } from "@/lib/paywall";
import { readProfile } from "@/lib/apply-answers";
import ReferenceCV from "@/models/ReferenceCV";
import User from "@/models/User";
import { connectDB } from "@/utils/connect";

async function guard() {
  const session = await auth();
  if (!session?.user?.id) return { response: Response.json({ error: "Unauthorized" }, { status: 401 }) };
  const response = requirePremium(session);
  return response ? { response } : { userId: session.user.id };
}

export async function GET() {
  const { response, userId } = await guard();
  if (response) return response;
  try {
    await connectDB();
    const [user, cv] = await Promise.all([
      User.findById(userId).select("+applyProfile").lean(),
      ReferenceCV.findOne({ userId }).select("basics.profiles basics.location").lean(),
    ]);
    const find = (re) => (cv?.basics?.profiles ?? []).find((p) => re.test(`${p?.network} ${p?.url}`))?.url ?? "";
    return Response.json({
      data: {
        answers: readProfile(user?.applyProfile),
        // Shown as placeholders: these are used when the saved field is empty.
        fromCv: { linkedin: find(/linkedin/i), github: find(/github/i) },
        saved: Boolean(user?.applyProfile),
      },
    });
  } catch (error) {
    console.error("Saved answers GET error:", error);
    return Response.json({ error: "Couldn't load your saved answers. Refresh the page." }, { status: 500 });
  }
}

export async function PUT(request) {
  const { response, userId } = await guard();
  if (response) return response;
  try {
    await connectDB();
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return Response.json({ error: "Couldn't read your answers. Try again." }, { status: 400 });
    }
    const user = await User.findById(userId).select("+applyProfile").lean();
    const answers = readProfile({ ...readProfile(user?.applyProfile), ...body });
    await User.updateOne({ _id: userId }, { $set: { applyProfile: answers } });
    return Response.json({ data: answers });
  } catch (error) {
    console.error("Saved answers PUT error:", error);
    return Response.json({ error: "Couldn't save your answers. Try again." }, { status: 500 });
  }
}
