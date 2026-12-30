import InboxEvent from "@/models/InboxEvent";
import Application from "@/models/Application";
import { chat, MODEL_FAST } from "@/lib/groq";
import { getGmailConnection, getGmailMetadata, listGmailMessages } from "@/lib/gmail";
import { INBOX_TARGET, nextApplicationStatus, pickApplicationMatch } from "@/lib/autopilot-rules";
import { extractJsonString } from "@/utils/llm-json";
import { followUpDateFor } from "@/lib/applications";

// ATS and recruiting senders whose mail is about an application. Gmail's
// from: search matches the domain, so one entry covers every subdomain.
const ATS_DOMAINS = [
  "greenhouse.io",
  "lever.co",
  "myworkdayjobs.com",
  "workday.com",
  "ashbyhq.com",
  "smartrecruiters.com",
  "icims.com",
  "workable.com",
  "jobvite.com",
  "breezy.hr",
  "bamboohr.com",
  "teamtailor.com",
  "recruitee.com",
  "personio.de",
  "successfactors.com",
  "taleo.net",
];

const MAX_MESSAGES = 10;
const KINDS = new Set(["confirmation", "screening", "interview", "offer", "rejection", "other"]);

export function buildInboxQuery() {
  return `from:(${ATS_DOMAINS.join(" OR ")}) newer_than:14d`;
}

const CLASSIFY_PROMPT = `You read emails sent by job application systems and say what happened. Return ONLY JSON:
{"kind":"confirmation|screening|interview|offer|rejection|other","company":"Company name or empty","role":"Job title or empty","confidence":0.0}

Rules:
- confirmation: the employer received the application.
- screening: a recruiter screen, phone screen, questionnaire or take-home assessment.
- interview: an invitation to interview.
- offer: a job offer.
- rejection: they are not moving forward.
- other: anything else, such as job alerts, newsletters or unrelated mail.
- company and role must come from the email itself. Never invent them.
- confidence is how sure you are about kind, from 0 to 1.`;

async function classifyMessage({ from, subject, snippet }) {
  const completion = await chat({
    model: MODEL_FAST,
    // Gmail content goes to Groq only, as the privacy policy promises.
    fallback: false,
    messages: [
      { role: "system", content: CLASSIFY_PROMPT },
      {
        role: "user",
        content: `From: ${from}\nSubject: ${subject}\nPreview: ${snippet}`,
      },
    ],
    response_format: { type: "json_object" },
    temperature: 0,
    max_tokens: 300,
  });

  const text = completion.choices[0]?.message?.content;
  if (!text) return null;
  try {
    const raw = JSON.parse(extractJsonString(text));
    return {
      kind: KINDS.has(raw.kind) ? raw.kind : "other",
      company: String(raw.company ?? "").slice(0, 120),
      role: String(raw.role ?? "").slice(0, 120),
      confidence: Math.max(0, Math.min(1, Number(raw.confidence) || 0)),
    };
  } catch {
    return null;
  }
}

function headerMap(message) {
  return Object.fromEntries(
    (message.payload?.headers ?? []).map((h) => [String(h.name ?? "").toLowerCase(), String(h.value ?? "")])
  );
}

/**
 * Moves one application to the stage an email implies. Returns the new stage,
 * or "" when the application was already there or further along.
 */
export async function applyInboxUpdate({ userId, application, kind, subject }) {
  const target = INBOX_TARGET[kind];
  const next = nextApplicationStatus(application.status, target);
  if (!next) return "";

  const now = new Date();
  await Application.updateOne(
    { _id: application._id, userId },
    {
      $set: {
        status: next,
        // The new stage starts its own wait, and its own reminder.
        followUpDate: followUpDateFor(next, now),
        ...(application.status === "evaluated" && next !== "evaluated" ? { appliedAt: now } : {}),
      },
      $unset: { followUpReminderSentAt: 1 },
      $push: {
        statusHistory: {
          kind: "stage",
          status: next,
          date: now,
          note: `From your inbox: ${subject}`.slice(0, 300),
        },
      },
    }
  );
  return next;
}

/**
 * Reads new application mail from the connected inbox and moves the matching
 * applications forward. Returns counts for the cron log. Never stores the
 * email body: headers, snippet and the classification only.
 */
export async function runInboxSyncForUser(userId) {
  const connection = await getGmailConnection(userId);
  if (!connection.connected || !connection.canRead) return { skipped: "not_connected" };

  const messages = await listGmailMessages(userId, {
    q: buildInboxQuery(),
    maxResults: MAX_MESSAGES,
  });

  let processed = 0;
  let needsReview = 0;
  let ignored = 0;

  for (const message of messages) {
    const seen = await InboxEvent.exists({ userId, gmailMessageId: message.id });
    if (seen) continue;

    const meta = await getGmailMetadata(userId, message.id);
    const headers = headerMap(meta);
    const subject = headers.subject?.slice(0, 200) ?? "";
    const from = headers.from?.slice(0, 200) ?? "";
    const snippet = String(meta.snippet ?? "").slice(0, 300);
    const received = headers.date ? new Date(headers.date) : null;

    const classification = await classifyMessage({ from, subject, snippet }).catch((error) => {
      console.error("Inbox classify error:", error);
      return null;
    });
    if (!classification) continue;

    const base = {
      userId,
      gmailMessageId: message.id,
      threadId: message.threadId ?? meta.threadId ?? "",
      from,
      subject,
      receivedAt: received && !Number.isNaN(received.getTime()) ? received : null,
      kind: classification.kind,
      company: classification.company,
      role: classification.role,
      confidence: classification.confidence,
    };

    // Claim the message before touching an application, so overlapping runs
    // cannot apply the same email twice.
    const claim = await InboxEvent.updateOne(
      { userId, gmailMessageId: message.id },
      { $setOnInsert: { ...base, state: "needs_review" } },
      { upsert: true }
    ).catch((error) => {
      if (error?.code === 11000) return { upsertedCount: 0 };
      throw error;
    });
    if (!claim.upsertedCount) continue;

    const target = INBOX_TARGET[classification.kind];
    if (!target || classification.kind === "other" || classification.confidence < 0.4) {
      await InboxEvent.updateOne(
        { userId, gmailMessageId: message.id },
        { $set: { state: "ignored", note: "Not an application update" } }
      );
      ignored++;
      continue;
    }

    const applications = await Application.find({ userId })
      .select("jobTitle jobCompany status updatedAt")
      .sort({ updatedAt: -1 })
      .limit(200)
      .lean();
    const { application } = pickApplicationMatch(applications, {
      company: classification.company,
      role: classification.role,
    });

    if (!application) {
      needsReview++;
      continue;
    }

    const next = await applyInboxUpdate({
      userId,
      application,
      kind: classification.kind,
      subject,
    });

    await InboxEvent.updateOne(
      { userId, gmailMessageId: message.id },
      {
        $set: {
          applicationId: application._id,
          state: "processed",
          appliedStatus: next ?? "",
          note: next ? "" : "Stage already up to date",
        },
      }
    );
    processed++;
  }

  return { processed, needsReview, ignored };
}
