// Sends one approved application through a hosted browser at browser-use.
// A test, off by default: see submitAllowed. The rules live in
// lib/auto-submit-rules.js, this file only talks to the API and the database.
import Application from "@/models/Application";
import TailoredCV from "@/models/TailoredCV";
import { buildCvPdf } from "@/lib/cv-pdf";
import {
  OUTPUT_SCHEMA,
  RETRYABLE,
  readOutcome,
  submitBlocker,
  submitLimits,
  submitTask,
} from "@/lib/auto-submit-rules";
import { startOfUtcDay } from "@/lib/autopilot-rules";
import { buildPdfFilename } from "@/utils/pdf-filename";

const API = "https://api.browser-use.com/api/v4";
const GIVE_UP_MS = 30 * 60 * 1000;
const FOLLOW_UP_DAYS = 7;

async function call(path, { method = "GET", body } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      "X-Browser-Use-API-Key": process.env.BROWSER_USE_API_KEY,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) {
    const error = new Error(`browser-use ${method} ${path.split("/")[1]} ${res.status}`);
    error.status = res.status;
    throw error;
  }
  return res.status === 204 ? null : res.json().catch(() => null);
}

const setSubmission = (application, submission) =>
  Application.updateOne({ _id: application._id }, { $set: { submission } });

// The CV sits in the workspace, so it goes as soon as the run is over.
async function dropWorkspace(id) {
  if (!id) return;
  await call(`/workspaces/${id}`, { method: "DELETE" }).catch((error) =>
    console.error("Workspace delete failed:", error.message)
  );
}

/**
 * Starts the run. Resolves to { submission } or { blocker }.
 * The claim is one atomic update, so a double click can never send twice.
 */
export async function startSubmit({ userId, applicationId }) {
  const application = await Application.findOne({ _id: applicationId, userId }).select("+form +submission").lean();
  if (!application) return { blocker: "missing" };
  const blocker = submitBlocker(application);
  if (blocker) return { blocker };

  const { perDay, maxCostUsd } = submitLimits();
  const today = await Application.countDocuments({ "submission.startedAt": { $gte: startOfUtcDay() } });
  if (today >= perDay) return { blocker: "cap" };

  const claim = { state: "running", startedAt: new Date() };
  const claimed = await Application.updateOne(
    {
      _id: applicationId,
      userId,
      status: "evaluated",
      updatedAt: application.updatedAt,
      $or: [{ submission: null }, { "submission.state": { $in: RETRYABLE } }],
    },
    { $set: { submission: claim } }
  );
  if (!claimed.modifiedCount) return { blocker: "running" };

  let workspaceId;
  try {
    const cv = await TailoredCV.findOne({ _id: application.tailoredCVId, userId }).lean();
    if (!cv) throw new Error("tailored CV is gone");
    const pdf = await buildCvPdf(cv);
    const filename = buildPdfFilename(cv.basics?.name, "cv", application.jobTitle);
    workspaceId = (await call("/workspaces", { method: "POST", body: {} })).id;
    const upload = await call(`/workspaces/${workspaceId}/files/upload`, {
      method: "POST",
      body: { files: [{ name: filename, contentType: "application/pdf", size: pdf.length }] },
    });
    const put = await fetch(upload.files[0].uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": "application/pdf" },
      body: pdf,
      signal: AbortSignal.timeout(30_000),
    });
    if (!put.ok) throw new Error(`CV upload ${put.status}`);

    let run;
    try {
      run = await call("/runs", {
        method: "POST",
        body: {
          task: submitTask({ jobUrl: application.jobUrl, fields: application.form.fields, filename }),
          outputSchema: OUTPUT_SCHEMA,
          workspaceId,
          attachedFileIds: [upload.files[0].id],
          maxCostUsd,
          // The service solves CAPTCHAs unless told not to. An employer that
          // asks for a person gets a person.
          browserSettings: { solveCaptchas: false },
          ...(process.env.AUTO_SUBMIT_MODEL ? { model: process.env.AUTO_SUBMIT_MODEL } : {}),
        },
      });
    } catch (error) {
      if (error.status && error.status < 500) throw error;
      // No clear answer: the run may have started, so this is not a clean
      // failure and must not be retried.
      const submission = { ...claim, state: "unconfirmed", workspaceId, finishedAt: new Date(), detail: "" };
      await setSubmission(application, submission);
      return { submission };
    }
    const submission = { ...claim, runId: run.id, workspaceId };
    // The run is live. If this write is lost, the claim stays "running" and
    // expires as unconfirmed, which is the safe side.
    await setSubmission(application, submission).catch((error) =>
      console.error("Auto submit save error:", error.message)
    );
    return { submission };
  } catch (error) {
    console.error("Auto submit start error:", error.message);
    await dropWorkspace(workspaceId);
    const submission = { ...claim, state: "failed", finishedAt: new Date(), detail: "" };
    await setSubmission(application, submission);
    return { submission };
  }
}

/** Checks a running submission and records its outcome once. */
export async function settleSubmit(application) {
  const current = application.submission;
  if (current?.state !== "running") return current ?? null;
  const expired = Date.now() - new Date(current.startedAt).getTime() > GIVE_UP_MS;

  let run = null;
  if (current.runId) {
    const { status } = await call(`/runs/${current.runId}/status`);
    if (["completed", "failed", "cancelled"].includes(status)) run = await call(`/runs/${current.runId}`);
    else if (!expired) return current;
    else await call(`/runs/${current.runId}/cancel`, { method: "POST" }).catch(() => {});
  } else if (!expired) return current;

  const now = new Date();
  const submission = { ...current, ...readOutcome(run), finishedAt: now };
  const applied = ["confirmed", "already_applied"].includes(submission.state);
  // Matching on the old state keeps two polls from both writing history.
  await Application.updateOne(
    { _id: application._id, "submission.state": "running" },
    {
      $set: {
        submission,
        ...(applied && application.status === "evaluated"
          ? { status: "applied", appliedAt: now, followUpDate: new Date(now.getTime() + FOLLOW_UP_DAYS * 864e5) }
          : {}),
      },
      ...(applied && application.status === "evaluated"
        ? {
            $push: {
              statusHistory: {
                kind: "stage",
                status: "applied",
                date: now,
                note:
                  submission.state === "confirmed"
                    ? "FitMyCV sent the form and the employer's page confirmed it"
                    : "The employer's page said you had already applied",
              },
            },
          }
        : {}),
    }
  );
  await dropWorkspace(current.workspaceId);
  return submission;
}

/** Settles runs whose user closed the page, so no CV is left in a workspace. */
export async function settleStaleSubmits() {
  if (!process.env.BROWSER_USE_API_KEY) return 0;
  const running = await Application.find({ "submission.state": "running" })
    .select("status +submission")
    .limit(20)
    .lean();
  for (const application of running) {
    await settleSubmit(application).catch((error) => console.error("Submit settle error:", error.message));
  }
  return running.length;
}
