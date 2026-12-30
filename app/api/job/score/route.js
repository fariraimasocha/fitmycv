import { auth } from "@/lib/auth";
import { requirePremium } from "@/lib/paywall";
import { fitScore, MAX_LINES } from "@/lib/fit-score";

const MAX_LINE_CHARS = 600;

const strings = (list) =>
  (Array.isArray(list) ? list : [])
    .slice(0, MAX_LINES)
    .map((item) => (typeof item === "string" ? item.slice(0, MAX_LINE_CHARS) : ""));

const labels = (list) =>
  (Array.isArray(list) ? list : []).slice(0, MAX_LINES).map((item) => ({ status: item?.status }));

// The score is worked out from the requirement labels (/api/job/evidence), so
// this makes no model call. Body: { jobData, evidence }.
export async function POST(request) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const paywallResponse = requirePremium(session);
  if (paywallResponse) return paywallResponse;

  const body = await request.json().catch(() => null);
  const { jobData, evidence } = body ?? {};
  if (!jobData || typeof jobData !== "object" || !evidence || typeof evidence !== "object") {
    return Response.json({ error: "Upload your CV and add a job first." }, { status: 400 });
  }

  const data = fitScore(
    {
      requirements: strings(jobData.requirements),
      qualifications: strings(jobData.qualifications),
      salary: typeof jobData.salary === "string" ? jobData.salary : "",
    },
    {
      requirements: labels(evidence.requirements),
      qualifications: labels(evidence.qualifications),
    },
  );

  // null when the posting has no line a CV can be checked against.
  return Response.json({ data });
}
