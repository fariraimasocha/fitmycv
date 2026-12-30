import { httpUrl } from "./tailored-preview.js";
// Pipeline stages, input cleaning, and the numbers behind the Applications
// Insights view. Insights are ported from Reactive Resume's
// features/applications/insights.ts. Pure, and shared by the API routes, the
// board, the table and the insights view.

// Stored keys predate the rename, so "evaluated" shows as Saved and
// "interviewing" as Interview. Relabelling avoids a data migration. Colors are
// Stage colors use the dashboard tokens: muted for saved and closed, ink for
// live stages, accent for an offer. Labels carry the rest.
export const STAGES = [
  { key: "evaluated", label: "Saved", color: "var(--dash-muted)" },
  { key: "applied", label: "Applied", color: "var(--dash-ink)" },
  { key: "screening", label: "Screening", color: "var(--dash-ink)" },
  { key: "interviewing", label: "Interview", color: "var(--dash-ink)" },
  { key: "offer", label: "Offer", color: "var(--dash-accent)" },
  { key: "rejected", label: "Rejected", color: "var(--dash-muted)" },
  { key: "withdrawn", label: "Withdrawn", color: "var(--dash-muted)" },
];

export const STAGE_BY_KEY = Object.fromEntries(STAGES.map((s) => [s.key, s]));
export const STAGE_LABEL = Object.fromEntries(STAGES.map((s) => [s.key, s.label]));

export function initials(name = "") {
  const letters = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join("");
  return letters.toUpperCase() || "?";
}

const TEXT_LIMITS = {
  jobTitle: 200,
  jobCompany: 200,
  jobUrl: 2000,
  location: 200,
  salary: 100,
  source: 100,
  jobDescription: 20000,
  notes: 10000,
  followUpNote: 500,
};

const clip = (value, max) => String(value ?? "").trim().slice(0, max);

/** The fields a user may set on an application, trimmed and capped. Anything else is dropped. */
export function pickApplicationFields(body = {}) {
  const out = {};
  for (const [field, max] of Object.entries(TEXT_LIMITS)) {
    if (typeof body[field] === "string") out[field] = clip(body[field], max);
  }
  // Rendered as a link, so anything but http(s) is refused.
  if (out.jobUrl) out.jobUrl = httpUrl(out.jobUrl);

  if (Array.isArray(body.tags)) {
    out.tags = [...new Set(body.tags.map((tag) => clip(tag, 40)).filter(Boolean))].slice(0, 10);
  }
  if (Array.isArray(body.contacts)) {
    out.contacts = body.contacts
      .map((c) => ({
        name: clip(c?.name, 100),
        role: clip(c?.role, 100),
        kind: clip(c?.kind, 50),
        email: clip(c?.email, 200),
        phone: clip(c?.phone, 50),
      }))
      .filter((c) => c.name)
      .slice(0, 20);
  }
  if (typeof body.archived === "boolean") out.archived = body.archived;
  return out;
}

/** The forward pipeline. Rejected and withdrawn are outcomes, not steps. */
const FORWARD = ["evaluated", "applied", "screening", "interviewing", "offer"];

/**
 * How far an application got, as an index into FORWARD. Reads the history,
 * not just the current status, so an application rejected after an interview
 * still counts as having reached the interview.
 */
function furthestStage(app) {
  const stages = [
    app.status,
    ...(app.statusHistory || []).filter((e) => (e.kind ?? "stage") === "stage").map((e) => e.status),
  ];
  return Math.max(0, ...stages.map((s) => FORWARD.indexOf(s)));
}

// How long each live stage may sit before it counts as gone quiet, in days.
// The numbers are freehire's, mapped to the stages this board has. Saved,
// rejected and withdrawn have no wait: there is nobody to chase.
export const STAGE_WAIT_DAYS = { applied: 21, screening: 18, interviewing: 12, offer: 5 };

const DAY_MS = 864e5;

/** Whole days since the application entered its current stage, or null when no date is known. */
export function daysInStage(app, now) {
  const entered = (app.statusHistory || [])
    .filter((e) => (e.kind ?? "stage") === "stage" && e.status === app.status && e.date)
    .map((e) => new Date(e.date).getTime())
    .filter((time) => !Number.isNaN(time))
    .sort((a, b) => b - a)[0];
  const fallback = app.status === "evaluated" ? app.createdAt : app.appliedAt ?? app.createdAt;
  const since = entered ?? (fallback ? new Date(fallback).getTime() : NaN);
  if (Number.isNaN(since)) return null;
  return Math.max(0, Math.floor((now - since) / DAY_MS));
}

/** True once a live application has waited its stage's full wait with no change. */
export function goneQuiet(app, now) {
  const wait = STAGE_WAIT_DAYS[app.status];
  if (!wait || app.archived) return false;
  const days = daysInStage(app, now);
  return days !== null && days >= wait;
}

/** The day to follow up after entering `status` on `from`, or null for a stage with no wait. */
export function followUpDateFor(status, from) {
  const wait = STAGE_WAIT_DAYS[status];
  return wait ? new Date(new Date(from).getTime() + wait * DAY_MS) : null;
}

const FOLLOW_UP_BODY = {
  applied: ({ role, company, applied }) =>
    `I applied for the ${role} role at ${company}${applied ? ` on ${applied}` : ""}. I am still interested, and I want to make sure my application reached the right person. Could you tell me whether the role is still open, and when you expect to make first decisions?`,
  screening: ({ role, company }) =>
    `Thank you for getting back to me about the ${role} role at ${company}. I am still interested. Could you tell me what the next step is, and when I should expect it?`,
  interviewing: ({ role, company }) =>
    `I am writing about my interviews for the ${role} role at ${company}. I am still interested. Could you tell me where the process stands, and when you expect to decide?`,
  offer: ({ role, company }) =>
    `Thank you for the offer for the ${role} role at ${company}. Before I decide, could you confirm the date you need my answer by, and who I should send my questions to?`,
  rejected: ({ role, company }) =>
    `Thank you for letting me know about the ${role} role at ${company}. If you can share one thing that would have made my application stronger, I would be grateful. Please keep me in mind for roles like this one.`,
};

/**
 * A follow-up message for the stage the application is in, built from its own
 * fields. Returns "" for Saved and Withdrawn, where there is nothing to chase.
 */
// ponytail: English only and one template per stage, so it costs no model
// call. If users ask for other languages, move the templates into messages/.
export function followUpDraft(app, { name = "" } = {}) {
  const body = FOLLOW_UP_BODY[app.status];
  if (!body) return "";
  const contact = String(app.contacts?.[0]?.name ?? "").trim().split(/\s+/)[0];
  const appliedTime = app.appliedAt ? new Date(app.appliedAt).getTime() : NaN;
  const applied = Number.isNaN(appliedTime)
    ? ""
    : new Date(appliedTime).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
  return [
    contact ? `Hi ${contact},` : "Hello,",
    "",
    body({ role: app.jobTitle, company: app.jobCompany, applied }),
    "",
    "Thank you,",
    String(name).trim(),
  ]
    .join("\n")
    .trim();
}

const percent = (part, whole) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

export function computeInsights(applications) {
  const total = applications.length;
  const furthest = applications.map(furthestStage);
  const reached = FORWARD.map((_, i) => furthest.filter((f) => f >= i).length);
  const count = (status) => applications.filter((a) => a.status === status).length;

  const funnel = FORWARD.map((key, i) => ({
    key,
    label: STAGE_LABEL[key],
    color: STAGE_BY_KEY[key].color,
    count: count(key),
    reached: reached[i],
    share: percent(reached[i], total),
    conversion: i === 0 ? null : reached[i - 1] > 0 ? percent(reached[i], reached[i - 1]) : null,
  }));

  return {
    total,
    applied: reached[1],
    // Past "applied" means someone on the other side responded.
    responseRate: percent(reached[2], reached[1]),
    interviews: reached[3],
    offers: count("offer"),
    rejected: count("rejected"),
    funnel,
  };
}

/**
 * Counts dates into the last `weeks` calendar weeks, Sunday first, oldest to
 * newest. `now` is passed in so callers can keep render pure.
 */
export function computeTimeline(dates, now, weeks = 8) {
  const thisWeek = new Date(now);
  thisWeek.setHours(0, 0, 0, 0);
  thisWeek.setDate(thisWeek.getDate() - thisWeek.getDay());

  // setDate rather than adding milliseconds, so daylight saving never shifts a label.
  const buckets = Array.from({ length: weeks }, (_, i) => {
    const start = new Date(thisWeek);
    start.setDate(thisWeek.getDate() - (weeks - 1 - i) * 7);
    return {
      start: start.getTime(),
      label: `${start.getMonth() + 1}/${start.getDate()}`,
      count: 0,
    };
  });

  for (const date of dates) {
    const time = new Date(date).getTime();
    if (Number.isNaN(time) || time < buckets[0].start) continue;
    const bucket = buckets.findLast((b) => b.start <= time);
    if (bucket) bucket.count += 1;
  }

  return buckets.map(({ label, count }) => ({ label, count }));
}
