// "The posting asks for X and your CV does not show it. Have you done it?"
// Tailoring drops what the CV gives no ground for (lib/cv-facts). That is
// honest, but it silently loses real experience the user never wrote down.
// These helpers ask instead, and put a yes on the reference CV so every later
// CV can use it. The guards need no change: they read the reference CV.
import { unsupportedTerms } from "./cv-facts.js";

export const MAX_TERM_CHARS = 80;
export const MIN_LINE_CHARS = 10;
export const MAX_LINE_CHARS = 300;
export const MAX_CONFIRMATIONS = 200;

const key = (text) => String(text ?? "").trim().toLowerCase();

/**
 * Posting keywords the CV gives no ground for and the user has not said no
 * to. English only, because unsupportedTerms is.
 * ponytail: a yes is not filtered here, it is already on the CV. If a fresh
 * upload wipes it, the question comes back. Replaying saved answers onto a
 * new upload is the upgrade path.
 */
export function gapTerms(referenceCV, jobData, confirmations = [], limit = 5) {
  if (!referenceCV || !jobData) return [];
  const seen = new Set((confirmations || []).filter((c) => c?.answer === "no").map((c) => key(c.term)));
  const terms = [];
  for (const term of unsupportedTerms(referenceCV, jobData)) {
    const k = key(term);
    if (seen.has(k) || k.length > MAX_TERM_CHARS) continue;
    seen.add(k);
    terms.push(term.trim());
    if (terms.length === limit) break;
  }
  return terms;
}

const SKILLS_CATEGORY = /skill|technical|tool|technolog/i;
const BULLET_MARK = /^\s*([-•*▪◦·])\s+/;

/**
 * The CV with a confirmed term added. The term joins a skills group. When the
 * user names the role and says what they did, that line joins the role.
 * Returns a new object and leaves the input alone.
 */
export function applyConfirmation(cv, { term, workIndex, line }) {
  const name = String(term ?? "").trim();
  if (!name) return cv;

  const groups = (cv.skills || []).map((group) => ({ ...group, skills: [...(group.skills || [])] }));
  const listed = groups.some((group) => group.skills.some((skill) => key(skill) === key(name)));
  if (!listed) {
    const target =
      groups.find((group) => SKILLS_CATEGORY.test(group.category || "")) ?? (groups.length === 1 ? groups[0] : null);
    if (target) target.skills.push(name);
    else groups.push({ category: "Additional skills", skills: [name] });
  }

  const work = (cv.work || []).map((role) => ({ ...role }));
  const text = String(line ?? "").trim();
  const role = Number.isInteger(workIndex) ? work[workIndex] : null;
  if (role && text) {
    const existing = String(role.description ?? "").trimEnd();
    // Match the role's own bullet marker, so the new line reads as one of them.
    const mark = existing.match(BULLET_MARK)?.[1];
    const added = mark ? `${mark} ${text}` : text;
    role.description = existing ? `${existing}\n${added}` : added;
  }

  return { ...cv, skills: groups, work };
}

/** Validates an answer from the client. Returns { error } or the clean answer. */
export function readAnswer(body, workCount) {
  const term = typeof body?.term === "string" ? body.term.trim() : "";
  if (!term || term.length > MAX_TERM_CHARS) return { error: "Choose one of the listed skills." };
  if (body?.answer !== "yes" && body?.answer !== "no") return { error: "Answer yes or no." };
  if (body.answer === "no") return { term, answer: "no", workIndex: null, line: "" };

  const picked = body.workIndex !== null && body.workIndex !== undefined && body.workIndex !== "";
  const workIndex = picked ? Number(body.workIndex) : null;
  if (picked && !(Number.isInteger(workIndex) && workIndex >= 0 && workIndex < workCount)) {
    return { error: "Choose one of your roles." };
  }
  const line = typeof body.line === "string" ? body.line.replace(/\s+/g, " ").trim() : "";
  if (line.length > MAX_LINE_CHARS) return { error: `Keep it under ${MAX_LINE_CHARS} characters.` };
  if (picked && line.length < MIN_LINE_CHARS) return { error: "Say what you did in one line." };
  return { term, answer: "yes", workIndex, line: picked ? line : "" };
}
