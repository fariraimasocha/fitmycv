import mongoose from "mongoose";
import { auth } from "@/lib/auth";
import { applyUserAnswers } from "@/lib/apply-answers";
import { formTarget } from "@/lib/apply-form";
import { submitAllowed, submitBlocker } from "@/lib/auto-submit-rules";
import { settleSubmit } from "@/lib/auto-submit";
import { prepareForm, rememberAnswers } from "@/lib/form-prep";
import { requirePremium } from "@/lib/paywall";
import { groqRateLimited, tooManyRequests } from "@/lib/rate-limit";
import Application from "@/models/Application";
import { connectDB } from "@/utils/connect";

async function load(params) {
  const session = await auth();
  if (!session?.user?.id) return { response: Response.json({ error: "Unauthorized" }, { status: 401 }) };
  const paywall = requirePremium(session);
  if (paywall) return { response: paywall };
  await connectDB();
  const { id } = await params;
  const application = mongoose.isValidObjectId(id)
    ? await Application.findOne({ _id: id, userId: session.user.id }).select("+form +submission").lean()
    : null;
  if (!application) {
    return { response: Response.json({ error: "This application no longer exists." }, { status: 404 }) };
  }
  return { application, user: session.user };
}

// What the client needs. Run and workspace ids stay here.
function view(application, user) {
  const { form, submission } = application;
  return {
    supported: Boolean(formTarget(application.jobUrl)),
    form: form ? { source: form.source, preparedAt: form.preparedAt, fields: form.fields } : null,
    submit: submitAllowed(user)
      ? {
          blocker: submitBlocker(application),
          state: submission?.state ?? null,
          detail: submission?.detail ?? "",
        }
      : null,
  };
}

export async function GET(_request, { params }) {
  try {
    const { response, application, user } = await load(params);
    if (response) return response;
    if (application.submission?.state === "running") {
      application.submission = await settleSubmit(application).catch((error) => {
        console.error("Submit check error:", error.message);
        return application.submission;
      });
      if (["confirmed", "already_applied"].includes(application.submission.state)) application.status = "applied";
    }
    return Response.json({ data: view(application, user) });
  } catch (error) {
    console.error("Application form GET error:", error);
    return Response.json({ error: "Couldn't load the form. Refresh the page." }, { status: 500 });
  }
}

/** Reads the employer's form and fills it. Safe to run again. */
export async function POST(_request, { params }) {
  try {
    const { response, application, user } = await load(params);
    if (response) return response;
    if (application.submission?.state === "running") {
      return Response.json({ error: "Your application is being sent. Wait for it to finish." }, { status: 409 });
    }
    if (await groqRateLimited(user.id)) return tooManyRequests();
    const form = await prepareForm({ userId: user.id, applicationId: application._id });
    return Response.json({ data: view({ ...application, form }, user) });
  } catch (error) {
    console.error("Application form POST error:", error);
    return Response.json(
      { error: "Couldn't read this form. The job may be closed. Open the posting to check." },
      { status: 502 }
    );
  }
}

/** Saves the user's own answers, and keeps the reusable ones for next time. */
export async function PUT(request, { params }) {
  try {
    const { response, application, user } = await load(params);
    if (response) return response;
    if (!application.form) return Response.json({ error: "Prepare the form first." }, { status: 400 });
    if (application.submission?.state === "running") {
      return Response.json({ error: "Your application is being sent. Wait for it to finish." }, { status: 409 });
    }
    const body = await request.json().catch(() => ({}));
    const { fields, save, rejected } = applyUserAnswers(application.form.fields, body.answers, {
      company: application.jobCompany,
    });
    if (rejected.length) {
      const label = application.form.fields.find((f) => f.id === rejected[0])?.label ?? "";
      return Response.json({ error: `Check your answer to "${label}".` }, { status: 400 });
    }
    // Two quick saves must not undo each other, so only touched fields are set.
    const set = {};
    fields.forEach((field, index) => {
      if (field !== application.form.fields[index]) set[`form.fields.${index}`] = field;
    });
    if (Object.keys(set).length) {
      const result = await Application.updateOne(
        { _id: application._id, userId: user.id, "form.preparedAt": application.form.preparedAt },
        { $set: set }
      );
      if (!result.matchedCount) {
        return Response.json({ error: "The form changed. Refresh the page and try again." }, { status: 409 });
      }
      await rememberAnswers(user.id, save);
    }
    return Response.json({ data: view({ ...application, form: { ...application.form, fields } }, user) });
  } catch (error) {
    console.error("Application form PUT error:", error);
    return Response.json({ error: "Couldn't save your answer. Try again." }, { status: 500 });
  }
}
