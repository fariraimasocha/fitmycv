// Prepares one application's form: reads the questions from the employer,
// fills what we know, drafts what the CV proves, and stores the result.
import Application from "@/models/Application";
import Job from "@/models/Job";
import ReferenceCV from "@/models/ReferenceCV";
import TailoredCV from "@/models/TailoredCV";
import User from "@/models/User";
import { draftAnswers, readProfile, resolveForm } from "@/lib/apply-answers";
import { formTarget, loadApplyForm } from "@/lib/apply-form";
import { cvText } from "@/lib/treg";

/** Resolves to the stored form, or null when the hiring system does not publish it. */
export async function prepareForm({ userId, applicationId, jobText = "" }) {
  const application = await Application.findOne({ _id: applicationId, userId })
    .select("jobUrl jobTitle jobCompany jobDescription tailoredCVId +form")
    .lean();
  if (!application || !formTarget(application.jobUrl)) return null;

  const [form, user, cv, tailored, job] = await Promise.all([
    loadApplyForm(application.jobUrl),
    User.findById(userId).select("+applyProfile").lean(),
    ReferenceCV.findOne({ userId }).lean(),
    application.tailoredCVId ? TailoredCV.findOne({ _id: application.tailoredCVId, userId }).lean() : null,
    Job.findOne({ url: application.jobUrl }).select("country description").lean(),
  ]);
  if (!form) return null;

  const filled = resolveForm(form, {
    cv,
    profile: user?.applyProfile,
    coverLetter: tailored?.coverLetter,
    jobCountry: job?.country ?? null,
  });
  // Preparing again must not lose what the user typed or confirmed.
  const own = new Map((application.form?.fields ?? []).filter((f) => f.source === "you").map((f) => [f.id, f]));
  const kept = filled.map((field) => {
    const mine = own.get(field.id);
    return mine && mine.label === field.label ? { ...field, answer: mine.answer, source: "you", status: "ready" } : field;
  });
  const fields = await draftAnswers(kept, {
    cvText: cvText(cv),
    job: {
      title: application.jobTitle,
      company: application.jobCompany,
      text: jobText || job?.description || application.jobDescription,
    },
  });

  const saved = { source: form.source, preparedAt: new Date(), fields };
  await Application.updateOne({ _id: applicationId, userId }, { $set: { form: saved } });
  return saved;
}

/** Adds answers to the user's saved ones, newest last. */
export async function rememberAnswers(userId, entries) {
  if (!entries.length) return;
  const user = await User.findById(userId).select("+applyProfile").lean();
  const profile = readProfile(user?.applyProfile);
  const next = readProfile({ ...profile, custom: [...profile.custom, ...entries] });
  await User.updateOne({ _id: userId }, { $set: { applyProfile: next } });
}
