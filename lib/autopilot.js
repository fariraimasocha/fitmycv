import AutopilotEvent from "@/models/AutopilotEvent";
import Application from "@/models/Application";
import ReferenceCV from "@/models/ReferenceCV";
import TailoredCV from "@/models/TailoredCV";
import Job from "@/models/Job";
import User from "@/models/User";
import { getCvMatches } from "@/lib/matches";
import { scrapeJobPage } from "@/lib/job-extract";
import { parseJobText } from "@/lib/job-parse";
import { prepareForm } from "@/lib/form-prep";
import { findCompanyApplicationEmail } from "@/lib/company-contact";
import { tailorCvForUser } from "@/lib/tailor";
import { buildCvPdf } from "@/lib/cv-pdf";
import { autopilotAppliedMessage } from "@/lib/autopilot-email";
import { sendEmail } from "@/lib/email";
import { buildMimeMessage, toBase64Url } from "@/lib/gmail-mime";
import { getGmailConnection, getGmailProfile, sendGmailMessage } from "@/lib/gmail";
import {
  findApplicationEmail,
  isAutoSendable,
  normalizeApplyUrl,
  normalizeCompany,
  readAutopilotSettings,
  startOfUtcDay,
} from "@/lib/autopilot-rules";

const FOLLOW_UP_DAYS = 7;
const CANDIDATES = 12;

function isExcluded(company, excluded) {
  const name = normalizeCompany(company);
  if (!name) return false;
  return excluded.some((entry) => {
    const blocked = normalizeCompany(entry);
    return blocked && name.includes(blocked);
  });
}

function emailContent({ senderName, basics, coverLetter, jobData }) {
  const title = jobData.title || "the role";
  const company = jobData.company || "";
  const subject = `Application for ${title}${company ? ` at ${company}` : ""}`;
  const contact = [basics?.email, basics?.phone].filter(Boolean).join(" | ");
  const letter =
    String(coverLetter ?? "").trim() ||
    `Hello,\n\nI am applying for the ${title} role${company ? ` at ${company}` : ""}. My CV is attached.\n`;
  const signature = `\nBest regards,\n${senderName}${contact ? `\n${contact}` : ""}`;
  return { subject, text: `${letter}${signature}` };
}

function cvFilename(jobData) {
  const part = [jobData.company, jobData.title]
    .filter(Boolean)
    .join("-")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `CV-${part || "application"}.pdf`;
}

// The crawl keeps the full posting, so most jobs need no second visit. The
// company and pay come from the feed's own fields, not from the text.
async function readJob(url) {
  const job = await Job.findOne({ url }).select("title company location salary employmentType description").lean();
  if (!job?.description || job.description.length < 400) return (await scrapeJobPage(url)).text;
  return [
    `Title: ${job.title}`,
    `Company: ${job.company}`,
    job.location && `Location: ${job.location}`,
    job.employmentType && `Type: ${job.employmentType}`,
    job.salary && `Salary: ${job.salary}`,
    "",
    job.description,
  ]
    .filter((line) => line !== null && line !== undefined && line !== false)
    .join("\n");
}

/**
 * One Autopilot pass for one user: prepare a bounded number of matched jobs,
 * and send the application email when the mode allows it and the posting
 * lists an address. The cron route and the manual run button share this.
 */
export async function runAutopilotForUser(user, { maxJobs } = {}) {
  const settings = readAutopilotSettings(user.autopilot);
  if (!settings.enabled) return { skipped: "disabled" };

  const userId = String(user._id);
  // Stamped first: the cron picks the least recently run users, and the manual
  // run button uses it as a cooldown. A capped or CV-less run still counts as a
  // run, so those users go to the back of the queue instead of starving others.
  await User.updateOne({ _id: userId }, { $set: { "autopilot.lastRunAt": new Date() } });

  const cap = Math.max(1, Math.min(settings.dailyCap, maxJobs ?? settings.dailyCap));
  const since = startOfUtcDay();
  const used = await AutopilotEvent.countDocuments({
    userId,
    kind: { $in: ["prepared", "emailed"] },
    createdAt: { $gte: since },
  });
  let remaining = cap - used;
  if (remaining <= 0) return { skipped: "cap" };

  const referenceCV = await ReferenceCV.findOne({ userId }).lean();
  if (!referenceCV) return { skipped: "no_cv" };

  const connection = await getGmailConnection(userId);
  const { jobs } = await getCvMatches({ userId, isPremium: true, n: CANDIDATES });
  const candidates = jobs.filter(
    (job) => job.applyUrl && job.fit >= settings.minScore && !isExcluded(job.company, settings.excludedCompanies)
  );

  let prepared = 0;
  let emailed = 0;
  let failed = 0;
  let skipped = 0;
  let fromAddress = null;

  for (const job of candidates) {
    if (remaining <= 0) break;
    const key = normalizeApplyUrl(job.applyUrl);
    if (!key) continue;

    let event;
    try {
      event = await AutopilotEvent.create({
        userId,
        kind: "claimed",
        dedupeKey: key,
        jobUrl: job.applyUrl,
        jobTitle: job.title ?? "",
        jobCompany: job.company ?? "",
      });
    } catch (error) {
      if (error?.code !== 11000) throw error;
      // A Worker killed mid-run leaves a claim behind. After an hour it is
      // certainly dead, so the next run may take the job over.
      event = await AutopilotEvent.findOneAndUpdate(
        {
          userId,
          dedupeKey: key,
          kind: "claimed",
          updatedAt: { $lt: new Date(Date.now() - 3600e3) },
        },
        { $set: { kind: "claimed" } },
        { new: true }
      );
      if (!event) {
        skipped++;
        continue;
      }
    }

    const settle = (fields) => AutopilotEvent.updateOne({ _id: event._id }, { $set: fields });

    try {
      if (
        (await TailoredCV.exists({ userId, jobUrl: job.applyUrl })) ||
        (await Application.exists({ userId, jobUrl: job.applyUrl }))
      ) {
        await settle({ kind: "skipped", detail: "Already tailored this job" });
        skipped++;
        continue;
      }

      const text = await readJob(job.applyUrl);
      const jobData = await parseJobText(text);

      let emailCandidate = findApplicationEmail(text);

      const wantsEmail =
        settings.mode === "email" && connection.connected && connection.canSend;

      // No address in the posting: look on the company's own pages, but only
      // when the address is actually going to be used.
      if (!emailCandidate && wantsEmail && jobData.company) {
        emailCandidate = await findCompanyApplicationEmail({
          company: jobData.company,
        }).catch((error) => {
          console.error("Company contact search error:", error);
          return null;
        });
      }

      const contactEmail = emailCandidate?.email ?? null;
      const autoSendable = isAutoSendable(emailCandidate);

      const result = await tailorCvForUser({
        userId,
        referenceCV,
        jobData,
        jobUrl: job.applyUrl,
        matchScore: job.fit,
        applicationExtra: { source: "autopilot", tags: ["autopilot"] },
      });
      const application = result.application;

      const canEmail = wantsEmail && autoSendable && Boolean(application);

      if (!canEmail) {
        // The form is a bonus on top of the CV. Losing it never fails the job.
        const form = application
          ? await prepareForm({ userId, applicationId: application._id, jobText: text }).catch((error) => {
              console.error("Autopilot form error:", error);
              return null;
            })
          : null;
        const waiting = form ? form.fields.filter((f) => f.status === "needs_you").length : 0;
        const ready = !form
          ? "CV and cover letter ready"
          : waiting
            ? `CV, cover letter and form answers ready. ${waiting} ${waiting === 1 ? "question needs" : "questions need"} you.`
            : "CV, cover letter and every required answer ready to check";
        const detail = contactEmail
          ? autoSendable
            ? `Ready to email ${contactEmail}`
            : `Found ${contactEmail}, but it may not be an application address. Check it before sending.`
          : ready;
        await settle({
          kind: "prepared",
          channel: contactEmail ? "email" : "ats",
          detail,
          applicationId: application?._id,
          tailoredCVId: result.saved._id,
          contactEmail: contactEmail ?? "",
        });
        prepared++;
        remaining--;
        continue;
      }

      try {
        fromAddress ??= (await getGmailProfile(userId)).email;
        const pdf = await buildCvPdf(result.tailoredCV);
        const { subject, text: body } = emailContent({
          senderName: result.tailoredCV.basics?.name || user.name || "",
          basics: result.tailoredCV.basics,
          coverLetter: result.coverLetter,
          jobData,
        });
        const mime = buildMimeMessage({
          from: fromAddress || user.email,
          to: contactEmail,
          subject,
          text: body,
          attachments: [
            { filename: cvFilename(jobData), contentType: "application/pdf", content: pdf },
          ],
        });
        const sent = await sendGmailMessage(userId, toBase64Url(mime));

        await settle({
          kind: "emailed",
          channel: "email",
          detail: `Sent to ${contactEmail}`,
          applicationId: application._id,
          tailoredCVId: result.saved._id,
          contactEmail,
          gmailMessageId: sent.id,
        });
        emailed++;
        remaining--;

        // The email is out, so a bookkeeping failure must not mark it as
        // unsent and invite a second send next run.
        const now = new Date();
        const followUp = new Date(now.getTime() + FOLLOW_UP_DAYS * 864e5);
        await Application.updateOne(
          { _id: application._id, userId },
          {
            $set: { status: "applied", appliedAt: now, followUpDate: followUp },
            $push: {
              statusHistory: {
                kind: "stage",
                status: "applied",
                date: now,
                note: `Autopilot emailed ${contactEmail}`,
              },
            },
          }
        ).catch((error) => console.error("Autopilot application update error:", error));

        // Tell the user it went out. A failed notification never fails the run.
        if (user.marketingEmails !== false) {
          try {
            await sendEmail(
              autopilotAppliedMessage(user, {
                jobTitle: jobData.title,
                company: jobData.company,
                contactEmail,
                applicationId: application._id,
              })
            );
          } catch (error) {
            console.error("Autopilot applied email failed:", error);
          }
        }
      } catch (sendError) {
        console.error("Autopilot email error:", sendError);
        await settle({
          kind: "prepared",
          channel: "email",
          detail: `Email failed, the application is ready to send: ${String(sendError?.message ?? sendError).slice(0, 200)}`,
          applicationId: application?._id,
          tailoredCVId: result.saved._id,
          contactEmail,
        });
        prepared++;
        remaining--;
      }
    } catch (error) {
      console.error("Autopilot job error:", error);
      await settle({
        kind: "failed",
        detail: String(error?.message ?? error).slice(0, 300),
      });
      failed++;
    }
  }

  return { prepared, emailed, failed, skipped };
}
