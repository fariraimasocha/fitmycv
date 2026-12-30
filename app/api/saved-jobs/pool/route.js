import { auth } from "@/lib/auth";
import { requirePremium } from "@/lib/paywall";
import Job from "@/models/Job";
import JobDigestItem from "@/models/JobDigestItem";
import { connectDB } from "@/utils/connect";

// Save a job from the shared pool (the CV matches card, the board) into the
// same saved list the digest email writes to. Premium only, like that list.
export async function POST(request) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const paywall = requirePremium(session);
  if (paywall) return paywall;

  const { url } = await request.json().catch(() => ({}));
  if (!url) return Response.json({ error: "Choose a job first." }, { status: 400 });

  try {
    await connectDB();
    // The pool is unique on url, so the apply link identifies the row without
    // a session ever seeing the Mongo id.
    const job = await Job.findOne({ url }).select("-description").lean();
    if (!job) return Response.json({ error: "That job is no longer listed." }, { status: 404 });

    // The snapshot is what /dashboard/saved renders, so it uses the same
    // field names the digest rows have.
    await JobDigestItem.updateOne(
      { userId: session.user.id, jobId: String(job._id) },
      {
        $set: {
          saved: true,
          savedAt: new Date(),
          job: {
            title: job.title,
            company: job.company,
            logo: job.logo ?? null,
            applyLink: job.url,
            city: job.location ?? null,
            isRemote: job.remote ?? true,
            salary: job.salary ?? null,
            postedAt: job.postedAt ?? null,
          },
        },
        $setOnInsert: { sentAt: new Date() },
      },
      { upsert: true }
    );
    return Response.json({ ok: true });
  } catch (error) {
    console.error("Save pool job error:", error);
    return Response.json({ error: "Couldn't save this job. Try again." }, { status: 500 });
  }
}
