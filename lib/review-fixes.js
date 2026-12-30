import { bulletsOf } from "./ats/rules.js";

// Applies AI review suggestions as exact text swaps. No model call: the user
// gets the line they saw on screen, and nothing else in the CV changes.
// Lines are the summary (as one block) and each work bullet.

// Letters and digits only, so the model's cleaned up dashes and quotes still
// match the CV's own punctuation.
const norm = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

function cvLines(cv) {
  const summary = String(cv?.basics?.summary ?? "").trim();
  return [...(summary ? [summary] : []), ...(cv?.work || []).flatMap((job) => bulletsOf(job?.description))];
}

const countLine = (cv, line) => cvLines(cv).filter((l) => l === line).length;

/** True when the fix points at exactly one line of this CV. */
export function canApply(cv, fix) {
  return Boolean(fix?.original && fix?.rewrite) && countLine(cv, fix.original) === 1;
}

/** The same fix the other way round, for undo. */
export const reverseFix = (fix) => ({ original: fix.rewrite, rewrite: fix.original });

/** Read from the CV itself, so it stays right after undo, edits and other fixes. */
export function isApplied(cv, fix) {
  return canApply(cv, reverseFix(fix)) && countLine(cv, fix.original) === 0;
}

/** A new CV with every applicable fix swapped in. The input is not mutated. */
export function applyReviewFixes(cv, fixes) {
  return fixes.reduce((draft, fix) => {
    if (!canApply(draft, fix)) return draft;
    if (String(draft.basics?.summary ?? "").trim() === fix.original) {
      return { ...draft, basics: { ...draft.basics, summary: fix.rewrite } };
    }
    return {
      ...draft,
      work: draft.work.map((job) => {
        if (!bulletsOf(job?.description).includes(fix.original)) return job;
        const lines = job.description.split("\n").map((line) =>
          // Slice, so the line keeps its own bullet marker.
          bulletsOf(line)[0] === fix.original ? line.slice(0, line.indexOf(fix.original)) + fix.rewrite : line,
        );
        return { ...job, description: lines.join("\n") };
      }),
    };
  }, cv);
}

const BLANKS = /(?<![\p{L}\p{N}])(?:[XYZN]{1,3}[kKmM]?|[xyzn]{1,2}(?=\s*%))(?![\p{L}\p{N}])|\[[^\]]*\]|<[^>]*>|_{2,}/gu;
// ponytail: spelled out numbers in English only. Add other languages if they slip through.
const NUMBERS =
  /\p{Nd}+(?:[.,]\p{Nd}+)*|\b(?:two|three|four|five|six|seven|eight|nine|ten|twelve|twenty|dozens?|hundreds?|thousands?|millions?|billions?)\b/gu;

// The model likes to tack on a result nobody claimed: ", improving stability".
// ponytail: English only, and only the ", verbing ..." form. The prompt covers the rest.
const TACKED_ON =
  /,\s+(?:thereby\s+|while\s+|and\s+)?(allowing|achieving|boosting|contributing|delivering|driving|enabling|enhancing|ensuring|facilitating|improving|increasing|leading|optimizing|reducing|resulting|streamlining|supporting)\b(?:[^.]|\.(?=\d))*/giu;

function dropTackedOn(original, rewrite) {
  const known = String(original).toLowerCase();
  return rewrite.replace(TACKED_ON, (clause, verb) => (known.includes(verb.toLowerCase()) ? clause : ""));
}

/** False when the rewrite has a blank to fill in, or a number the original line does not. */
export function isSafeRewrite(original, rewrite) {
  return [BLANKS, NUMBERS].every((pattern) => {
    const known = new Set(String(original).match(pattern) || []);
    return (String(rewrite).match(pattern) || []).every((token) => known.has(token));
  });
}

/**
 * Ties model suggestions to the CV. `original` becomes the CV's own text, or
 * null when it does not match exactly one line. An unusable rewrite becomes null.
 */
export function anchorSuggestions(cv, suggestions) {
  const lines = cvLines(cv);
  const taken = new Set();
  return suggestions.map((suggestion) => {
    const wanted = norm(suggestion.original ?? "");
    const matches = wanted ? lines.filter((line) => norm(line) === wanted) : [];
    const original = matches.length === 1 && !taken.has(matches[0]) ? matches[0] : null;
    // One line in the CV is one line of text, with no list marker of its own.
    const line = bulletsOf(String(suggestion.rewrite ?? "").replace(/\s+/g, " "))[0];
    const rewrite = original && line ? dropTackedOn(original, line) : null;
    const usable = rewrite && norm(rewrite) !== norm(original) && !lines.includes(rewrite) && isSafeRewrite(original, rewrite);
    if (usable) taken.add(original);
    return { ...suggestion, original, rewrite: usable ? rewrite : null };
  });
}
