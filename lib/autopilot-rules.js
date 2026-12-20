// Pure Autopilot rules: URL and email cleaning, inbox classification mapping
// and application matching. No database or network, so scripts/check-autopilot
// can test all of it.

export const AUTOPILOT_DEFAULTS = {
  enabled: false,
  mode: "prepare",
  minScore: 60,
  dailyCap: 3,
  excludedCompanies: [],
  hideHowItWorks: false,
};

export function readAutopilotSettings(value) {
  const settings = value ?? {};
  return {
    ...AUTOPILOT_DEFAULTS,
    ...settings,
    excludedCompanies: Array.isArray(settings.excludedCompanies) ? settings.excludedCompanies : [],
  };
}

const TRACKING_PARAM = /^(utm_|gclid$|fbclid$|msclkid$|ref$|source$|trk$|lever-)/i;

// The same posting is reached with different tracking params from the pool,
// the digest and a link click. One key per posting keeps the claim unique.
export function normalizeApplyUrl(input) {
  try {
    const url = new URL(String(input ?? ""));
    url.hash = "";
    for (const key of [...url.searchParams.keys()]) {
      if (TRACKING_PARAM.test(key)) url.searchParams.delete(key);
    }
    const path = url.pathname.replace(/\/+$/, "");
    return `${url.hostname.replace(/^www\./i, "").toLowerCase()}${path}${url.search}`.toLowerCase();
  } catch {
    return String(input ?? "").trim().toLowerCase();
  }
}

// Never an application channel: automated senders, assets, legal addresses.
const BAD_EMAIL =
  /(noreply|no-reply|donotreply|do-not-reply|example\.|sentry|wixpress|@\dx\.|\.(png|jpe?g|gif|webp|svg)$|privacy|unsubscribe|abuse@|press@|legal@)/i;

// Words near an address that say it is how to apply.
const APPLY_CUE = /\b(apply|applications?|send|submit|email|e-mail|forward|attach|resume|cv|cover letter)\b/i;

const CONTEXT_BEFORE = 120;
const CONTEXT_AFTER = 80;

function contextAround(text, index, length) {
  const start = Math.max(0, index - CONTEXT_BEFORE);
  const end = Math.min(text.length, index + length + CONTEXT_AFTER);
  return text.slice(start, end).replace(/\s+/g, " ").trim();
}

// How much the local part itself says "application goes here".
function baseScore(local) {
  if (/^(jobs?|careers?|applications?|apply)$/.test(local)) return 4;
  if (/^(recruit(ing|ment)?|hiring|talent|vacanc(y|ies)|employment|resumes?|cv)$/.test(local)) return 3;
  if (/(jobs?|careers?|apply|recruit|hiring|talent)/.test(local)) return 3;
  if (local === "hr" || /^hr[._-]/.test(local)) return 2;
  // Real but generic inboxes. Fine to show, never to email on the user's behalf.
  if (/^(support|info|hello|contact|admin|enquir(y|ies)|inquir(y|ies)|office|team|sales|billing)$/.test(local)) return 0;
  return 1;
}

/**
 * Every plausible address on the page, best first, with the sentence around it.
 * An address next to apply language outranks a better-looking one in a footer.
 */
export function applicationEmailCandidates(text) {
  const source = String(text ?? "");
  const best = new Map();
  for (const match of source.matchAll(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi)) {
    const email = match[0].toLowerCase().replace(/[.,;:]+$/, "");
    if (BAD_EMAIL.test(email)) continue;
    const context = contextAround(source, match.index ?? 0, match[0].length);
    const base = baseScore(email.split("@")[0]);
    const explicit = APPLY_CUE.test(context);
    const candidate = { email, base, explicit, score: base + (explicit ? 3 : 0), context };
    const previous = best.get(email);
    if (!previous || candidate.score > previous.score) best.set(email, candidate);
  }
  return [...best.values()].sort((a, b) => b.score - a.score || a.email.localeCompare(b.email));
}

/** The best address on the page, or null. Check isAutoSendable before sending. */
export function findApplicationEmail(text) {
  return applicationEmailCandidates(text)[0] ?? null;
}

/**
 * True only for addresses that read as an application channel: jobs@, careers@
 * and the like, or hr@ when the text says to apply there. A generic inbox such
 * as support@ is never emailed on the user's behalf.
 */
export function isAutoSendable(candidate) {
  if (!candidate) return false;
  return candidate.base >= 3 || (candidate.base >= 2 && candidate.explicit);
}

/** Midnight UTC of the day `now` falls in. The daily cap resets here. */
export function startOfUtcDay(now = new Date()) {
  const day = new Date(now);
  day.setUTCHours(0, 0, 0, 0);
  return day;
}

// Same forward pipeline as lib/applications.js, kept here so the pure rules
// module stays importable from a plain node script.
export const APPLICATION_FORWARD = ["evaluated", "applied", "screening", "interviewing", "offer"];

export const INBOX_TARGET = {
  confirmation: "applied",
  screening: "screening",
  interview: "interviewing",
  offer: "offer",
  rejection: "rejected",
};

/**
 * The status to move to, or null when the email adds nothing: never backwards,
 * never out of a closed application, and a repeat of the current stage is not
 * a move. A rejection is an outcome, so it can follow any open stage.
 */
export function nextApplicationStatus(current, target) {
  if (!target) return null;
  if (target === "rejected") {
    return current === "rejected" || current === "withdrawn" ? null : "rejected";
  }
  if (current === "rejected" || current === "withdrawn") return null;
  const from = Math.max(0, APPLICATION_FORWARD.indexOf(current));
  const to = APPLICATION_FORWARD.indexOf(target);
  if (to < 0 || to <= from) return null;
  return target;
}

export function normalizeCompany(name) {
  return String(name ?? "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/\b(inc|incorporated|ltd|limited|llc|corp|corporation|gmbh|plc|pty|co)\b\.?/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function words(value) {
  return new Set(String(value ?? "").toLowerCase().match(/[a-z0-9]{3,}/g) ?? []);
}

export function scoreApplicationMatch(application, { company, role } = {}) {
  const theirs = normalizeCompany(application?.jobCompany);
  const ours = normalizeCompany(company);
  let score = 0;
  if (theirs && ours) {
    if (theirs === ours) score += 3;
    else if (theirs.length >= 3 && ours.length >= 3 && (theirs.includes(ours) || ours.includes(theirs))) {
      score += 2;
    }
  }
  const roleWords = words(role);
  const appWords = words(application?.jobTitle);
  const overlap = [...roleWords].filter((word) => appWords.has(word)).length;
  return score + Math.min(overlap * 0.5, 1.5);
}

/**
 * Best application for a classified email, requiring a real company or role
 * signal. A near-tie between two rows is ambiguous and goes to review instead
 * of guessing.
 */
export function pickApplicationMatch(applications, info) {
  const ranked = (applications ?? [])
    .map((application) => ({ application, score: scoreApplicationMatch(application, info) }))
    .sort((a, b) => b.score - a.score);
  const best = ranked[0];
  if (!best || best.score < 2) return { application: null, ambiguous: false };
  if (ranked[1] && best.score - ranked[1].score < 0.5) return { application: null, ambiguous: true };
  return { application: best.application, ambiguous: false };
}
