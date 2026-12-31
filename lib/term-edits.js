import { cvToText } from "./ats/rules.js";
import { hasTerm } from "./bullet-diff.js";
import { keepsFacts, unclaimedChecker } from "./cv-facts.js";
import { gapTerms } from "./cv-confirm.js";
import { anchorSuggestions } from "./review-fixes.js";
import { stem, tokenize } from "./keywords.js";
import { extractSkills } from "./resume-job-match.js";
import { claimedSkillChecker } from "./skill-guard.js";

// What is left to do about the job's words on a tailored CV. Words the CV
// already gives ground for become edits. The rest are asked about.

const lower = (term) => String(term).trim().toLowerCase();
const unique = (terms) => [...new Map(terms.map((term) => [lower(term), term]).reverse()).values()].reverse();
const keywordsOf = (jobData) => (jobData?.keywords || []).filter((term) => typeof term === "string" && term.trim()).map((term) => term.trim());

/**
 * Every word the score marks as missing, best first, under its full name: the
 * scorer counts "typed functional", the posting says "Typed functional programming".
 */
export function missingTerms(jobData, coverage) {
  const keywords = keywordsOf(jobData).sort((a, b) => a.length - b.length);
  const stems = (term) => tokenize(term).map(stem);
  const fullName = (term) => keywords.find((keyword) => stems(term).every((word) => stems(keyword).includes(word))) ?? term;
  return unique([...(coverage?.skillsMissing || []), ...(coverage?.missing || []).map(fullName)]);
}

/** "AWS" and "API contracts" can go in a skills list. "Delivery" only makes sense in a line. */
export function isSkillTerm(term, jobData) {
  return /\s/.test(term.trim()) || extractSkills(term).length > 0 || keywordsOf(jobData).some((keyword) => lower(keyword) === lower(term));
}

/**
 * Every job skill the CV does not show, so only the user can say yes. All of
 * them at once: a capped list refills after every answer and never ends, and
 * one left out here turns up later on the ATS tab. `edits` are the prepared
 * ones: a skill they already put in a line is not asked about too.
 */
export function termsToAsk(cv, jobData, coverage, confirmations, edits = []) {
  const written = new Set(edits.flatMap((edit) => edit.terms).map(lower));
  const no = new Set((confirmations || []).filter((c) => c?.answer === "no").map((c) => lower(c.term)));
  const missing = missingTerms(jobData, coverage).filter((term) => isSkillTerm(term, jobData) && !written.has(lower(term)));
  return unique([...missing, ...gapTerms(cv, jobData, confirmations, Infinity)]).filter((term) => !no.has(lower(term)));
}

/**
 * Whether a yes to this term can move the score. The score counts the job's
 * skills and its most used words, so "Twilio" in a long posting may count for
 * nothing. False is certain. True means it shares a word with something missing.
 */
export function countsInScore(term, coverage) {
  const skills = extractSkills(term);
  const words = new Set(tokenize(term).flatMap((token) => [token, ...token.split(/[./-]/)]).map(stem));
  return (
    (coverage?.skillsMissing || []).some((skill) => skills.includes(skill)) ||
    (coverage?.missing || []).some((missing) => tokenize(missing).some((word) => words.has(stem(word))))
  );
}

/** Job words that can be worked into a line: general ones, and skills the CV gives ground for. */
export function termsToWrite(cv, jobData, coverage) {
  const claimed = claimedSkillChecker(cv);
  const text = cvToText(cv);
  return unique([
    ...missingTerms(jobData, coverage).filter((term) => !isSkillTerm(term, jobData) || claimed(term)),
    ...keywordsOf(jobData).filter(claimed),
  ])
    .filter((term) => !hasTerm(text, term))
    .slice(0, 24);
}

const numbersIn = (text) => String(text).match(/\d+/g) || [];

/** The model's edits that are safe to offer, each with the job terms it really adds. */
export function safeTermEdits(cv, jobData, edits, terms) {
  const unclaimed = unclaimedChecker(cv, jobData);
  const used = new Set();
  return anchorSuggestions(cv, edits)
    .filter(({ original, rewrite }) => original && rewrite && keepsFacts(rewrite, original, unclaimed))
    // A result with its figure gone is a worse line, whatever word it gained.
    .filter(({ original, rewrite }) => numbersIn(original).every((number) => numbersIn(rewrite).includes(number)))
    .map(({ original, rewrite }) => ({
      original,
      rewrite,
      terms: terms.filter((term) => hasTerm(rewrite, term) && !hasTerm(original, term)),
    }))
    // "Wrote unit tests" opening with "Automated" is a new claim, not a new word.
    .filter(({ rewrite, terms: added }) => !added.some((term) => lower(rewrite).startsWith(lower(term))))
    // One line per term. Saying it again adds nothing to the score.
    .filter((edit) => {
      const fresh = edit.terms.some((term) => !used.has(term));
      if (fresh) edit.terms.forEach((term) => used.add(term));
      return fresh;
    });
}
