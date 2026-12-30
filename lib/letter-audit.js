// The checking pass on a cover letter. No model call.
//   trimLetter: cuts a letter that runs long, weakest sentences first.
//   letterEvidence: the CV lines the letter draws on.
//   unbackedClaims: sentences that name a skill the CV never shows.
// lockLetter (lib/cv-facts.js) already removed invented figures before this.
import { cvToText } from "./ats/rules.js";
import { isEnglish, pointsOf, skillsNotClaimed } from "./cv-facts.js";
import { isContent, stem, tokenize } from "./keywords.js";
import { claimedSkillChecker } from "./skill-guard.js";

// The prompt asks for 350 words at most. The slack keeps a letter that is a
// few words over from losing a whole sentence.
export const LETTER_WORD_LIMIT = 380;

const SENTENCE = /(?<=[.!?])\s+/;
const wordsIn = (value) => String(value).split(/\s+/).filter(Boolean).length;
const stemsOf = (value) => [...new Set(tokenize(String(value)).filter(isContent).map(stem))];

// A greeting, a sign-off and a name are short and do not end a sentence.
// ponytail: a closing line under 8 words ("Thank you for your time.") counts
// as a sign-off, so it is never trimmed and never matched.
const isBody = (line) => wordsIn(line) >= 8 && /[.!?]["')\]]?\s*$/.test(line);

/** The letter's body as sentences, each with the line it sits on. */
function bodySentences(letter) {
  const lines = String(letter || "").split("\n");
  const body = lines.map((line, at) => (isBody(line) ? at : -1)).filter((at) => at >= 0);
  const sentences = body.flatMap((at, n) => {
    const parts = lines[at].trim().split(SENTENCE);
    return parts.map((text, i) => ({
      at,
      i,
      text,
      // The opening and the closing sentence hold the letter together.
      fixed: (n === 0 && i === 0) || (n === body.length - 1 && i === parts.length - 1),
    }));
  });
  return { lines, sentences };
}

/**
 * The letter cut to the word limit. The sentences with the least in common
 * with the CV go first. The greeting, the sign-off, the opening and closing
 * sentences, and the last sentence of a paragraph always stay.
 */
export function trimLetter(letter, cv, limit = LETTER_WORD_LIMIT) {
  const text = String(letter || "");
  let over = wordsIn(text) - limit;
  if (over <= 0) return text;
  const { lines, sentences } = bodySentences(text);
  const known = new Set(stemsOf(cvToText(cv ?? {})));
  const link = (sentence) => {
    const stems = stemsOf(sentence.text);
    return stems.length ? stems.filter((s) => known.has(s)).length / stems.length : 0;
  };
  const left = new Map();
  for (const s of sentences) left.set(s.at, (left.get(s.at) ?? 0) + 1);
  const dropped = new Set();
  const weakest = sentences.filter((s) => !s.fixed).sort((a, b) => link(a) - link(b));
  for (const sentence of weakest) {
    if (over <= 0) break;
    if (left.get(sentence.at) <= 1) continue;
    dropped.add(sentence);
    left.set(sentence.at, left.get(sentence.at) - 1);
    over -= wordsIn(sentence.text);
  }
  if (!dropped.size) return text;
  const kept = new Map();
  for (const s of sentences) if (!dropped.has(s)) kept.set(s.at, [...(kept.get(s.at) ?? []), s.text]);
  return lines.map((line, at) => (kept.has(at) ? kept.get(at).join(" ") : line)).join("\n");
}

const MIN_SHARED = 3;
const MIN_SHARE = 0.4;
const MAX_EVIDENCE = 6;

/**
 * The work lines on the CV that the letter draws on, as
 * [{ line, role, sentence }]. A sentence and a line pair up when they share
 * enough of the same words. Each CV line is listed once.
 * ponytail: word overlap, not meaning. A sentence that rewords a line with
 * all new words is not matched, so an empty list does not prove the letter is
 * unfounded.
 */
export function letterEvidence(letter, cv) {
  const cvLines = (cv?.work || []).flatMap((role) =>
    pointsOf(role.description).map((line) => ({
      line,
      role: [role.position, role.company].filter(Boolean).join(", "),
      stems: stemsOf(line),
    })),
  );
  const used = new Set();
  const found = [];
  for (const { text } of bodySentences(letter).sentences) {
    const stems = new Set(stemsOf(text));
    let best = null;
    for (const entry of cvLines) {
      if (used.has(entry)) continue;
      const shared = entry.stems.filter((s) => stems.has(s)).length;
      if (shared < MIN_SHARED || shared / Math.min(entry.stems.length, stems.size) < MIN_SHARE) continue;
      if (!best || shared > best.shared) best = { entry, shared };
    }
    if (!best) continue;
    used.add(best.entry);
    found.push({ line: best.entry.line, role: best.entry.role, sentence: text });
    if (found.length >= MAX_EVIDENCE) break;
  }
  return found;
}

/**
 * Sentences that name a known skill the CV never claims, as
 * [{ sentence, terms }]. They are shown to the user, not removed: a letter may
 * honestly name a requirement the candidate is still learning. Skills in
 * `ignore` (the job title) are not claims.
 */
export function unbackedClaims(letter, cv, ignore = "") {
  const claimed = claimedSkillChecker(cv ?? {});
  const english = isEnglish(cvToText(cv ?? {}));
  const named = new Set(skillsNotClaimed(String(ignore || ""), () => false, true));
  return bodySentences(letter)
    .sentences.map(({ text }) => ({
      sentence: text,
      terms: skillsNotClaimed(text, claimed, english).filter((skill) => !named.has(skill)),
    }))
    .filter((claim) => claim.terms.length);
}
