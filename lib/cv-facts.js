// Keeps the facts on a CV true after a model has touched it. Two jobs:
//   checkDates: upload. The model copies dates out of the PDF text and has put
//     one job's dates on every job. Each date is held against that text.
//   lockFacts: tailoring and fixes. Names, employers, titles, dates and
//     education come from the user's CV. The model only supplies wording.
import { bulletsOf, cvToText, experienceYears, jobToText, parseCvDate, PRESENT_WORDS } from "./ats/rules.js";
import { similarity } from "./bullet-diff.js";
import { normalizeCv } from "./cv-patch.js";
import { isContent, stem, tokenize } from "./keywords.js";
import { extractSkills } from "./resume-job-match.js";
import { claimedSkillChecker } from "./skill-guard.js";

const DATE_IN_TEXT =
  /(?:\d{1,2}\s+)?\p{L}{3,10}\.?,?\s+(?:\d{1,2},\s+)?(?:19|20)\d{2}(?!\d)|\d{1,2}[/.]\d{1,2}[/.](?:19|20)\d{2}(?!\d)|\d{1,2}[/.](?:19|20)\d{2}(?!\d)|(?:19|20)\d{2}-\d{1,2}(?!\d)|(?:19|20)\d{2}(?!\d)/gu;

/** Every date in the CV text, with where it starts and ends. */
function datesInText(rawText) {
  return [...rawText.matchAll(DATE_IN_TEXT)].map((m) => {
    const year = Number(m[0].match(/(?:19|20)\d{2}/)[0]);
    const read = parseCvDate(m[0]);
    const month = read && read.lo === read.hi ? read.lo : null;
    return { at: m.index, end: m.index + m[0].length, year, month };
  });
}

/** Where the text shows this date. A year alone counts when no month is given. */
function mentionsOf(value, found, rawText) {
  const date = parseCvDate(value);
  const year = date && !date.present ? Math.floor(date.lo / 12) : Number(String(value).match(/(?:19|20)\d{2}/)?.[0]);
  if (!year) return null; // not a date we can check
  const sameYear = found.filter((d) => d.year === year);
  if (!date || date.lo !== date.hi) return sameYear;
  const exact = sameYear.filter((d) => d.month === date.lo);
  if (exact.length) return exact;
  const yearOnly = sameYear.filter((d) => d.month === null);
  if (yearOnly.length) return yearOnly;
  // "Mar '20", "03/20": short years are too loose to pair up, so they only
  // show that the year is there.
  const short = String(year).slice(2);
  return [...rawText.matchAll(new RegExp(`(?:\\p{L}{3}\\.?\\s?|['/-])'?${short}(?!\\d)`, "gu"))].map((m) => ({
    at: m.index,
    end: m.index + m[0].length,
  }));
}

/**
 * Dates the CV text does not support: ones it never shows, and ones used on
 * more roles than it shows them. Two jobs that share dates pass when the text
 * says so twice.
 */
export function dateProblems(cv, rawText) {
  const found = datesInText(rawText);
  if (!found.length) return [];
  const problems = [];

  for (const field of ["startDate", "endDate"]) {
    const uses = new Map();
    (cv.work || []).forEach((role, i) => {
      const value = role[field];
      if (!value || parseCvDate(value)?.present) return;
      uses.set(value, [...(uses.get(value) || []), i]);
    });
    for (const [value, roles] of uses) {
      const mentions = mentionsOf(value, found, rawText);
      if (!mentions || mentions.length >= roles.length) continue;
      // The roles printed closest to the date keep it.
      const distance = (i) => {
        const { position, company } = cv.work[i];
        const places = [position, company].filter(Boolean).map((s) => rawText.indexOf(s)).filter((at) => at >= 0);
        return Math.min(Infinity, ...mentions.flatMap((m) => places.map((at) => Math.abs(at - m.at))));
      };
      const wrong = [...roles].sort((a, b) => distance(a) - distance(b)).slice(mentions.length);
      for (const i of wrong) problems.push({ section: "work", i, field, value });
    }
  }

  (cv.education || []).forEach((entry, i) => {
    for (const field of ["startDate", "endDate"]) {
      if (entry[field] && mentionsOf(entry[field], found, rawText)?.length === 0) {
        problems.push({ section: "education", i, field, value: entry[field] });
      }
    }
  });
  return problems;
}

const THEN_PRESENT = new RegExp(`^\\s*(?:-|to|until|till)?\\s*(?:${PRESENT_WORDS})(?!\\p{L})`, "iu");

/**
 * The CV with unsupported dates emptied, so the user is asked for them instead
 * of being shown a wrong one. Also restores "Present" when the text has it
 * right after the start date and the model left the end blank.
 */
export function checkDates(cv, rawText) {
  const checked = structuredClone(cv);
  for (const { section, i, field } of dateProblems(cv, rawText)) checked[section][i][field] = "";
  const found = datesInText(rawText);
  for (const role of checked.work || []) {
    if (!role.startDate || role.endDate) continue;
    const mentions = mentionsOf(role.startDate, found, rawText) || [];
    if (mentions.some((m) => THEN_PRESENT.test(rawText.slice(m.end, m.end + 30)))) role.endDate = "Present";
  }
  return checked;
}

const NUMBER_WORDS = Object.fromEntries(
  "one two three four five six seven eight nine ten eleven twelve".split(" ").map((word, i) => [word, i + 1]),
);
const SCALE = { k: 1e3, thousand: 1e3, m: 1e6, million: 1e6, b: 1e9, bn: 1e9, billion: 1e9 };

/**
 * Numbers in a text as values, so "40,000", "40K" and "40 thousand" agree.
 * Percentages are marked, so "5 projects" does not vouch for "5%".
 */
function numbersIn(value) {
  const out = [];
  // A digit inside a name (S3, B2B) is not a figure.
  for (const m of String(value).matchAll(/(?<![\p{L}\d])(\d[\d,]*(?:\.\d+)?)(?:\s?(k|thousand|m|million|bn|b|billion)(?!\p{L}))?(\s?(?:%|per\s?cent))?/giu)) {
    out.push(`${Number(m[1].replace(/,/g, "")) * (SCALE[m[2]?.toLowerCase()] ?? 1)}${m[3] ? "%" : ""}`);
  }
  return out;
}

function knownNumbers(value) {
  const known = new Set(numbersIn(value));
  for (const word of String(value).toLowerCase().match(/\p{L}+/gu) || []) {
    if (NUMBER_WORDS[word]) known.add(String(NUMBER_WORDS[word]));
  }
  return known;
}

// The years, not the months: "2017-08" must not vouch for a made-up "8".
const yearsOf = (entry) => [entry.startDate, entry.endDate].join(" ").match(/(?:19|20)\d{2}/g)?.join(" ") ?? "";

// ponytail: digits only. An invented figure spelled out ("doubled", "fifty")
// still passes. Extend knownNumbers if the flow test starts finding them.
const invents = (line, known) => numbersIn(line).some((n) => !known.has(n));

// A Spanish CV that says "previsión" honestly becomes "forecasting" for an
// English job. Skills that are ordinary words are only held against a CV in
// English. Names such as Excel read the same in every language.
const ENGLISH = /\b(?:the|and|with|for)\b/i;
const PLAIN_WORDS = /(?:ing|tion|management|analysis|care|research|strategy|success|development)$/i;

/** Known skills the text names that the CV never claims. `claimed` comes from claimedSkillChecker. */
export const skillsNotClaimed = (text, claimed, english) =>
  extractSkills(text).filter((skill) => !claimed(skill) && (english || !PLAIN_WORDS.test(skill)));

export const isEnglish = (text) => ENGLISH.test(text);

/**
 * Keywords from the posting that this CV gives no ground for. The model likes to
 * write them in anyway, and turned building projects into "API services". Only
 * compared when both are in English, since a translation shares no words.
 */
export function unsupportedTerms(reference, jobData) {
  const same = [cvToText(reference), jobToText(jobData ?? {})].every((text) => ENGLISH.test(text));
  if (!same) return [];
  const claimed = claimedSkillChecker(reference);
  return (jobData.keywords || []).filter((term) => typeof term === "string" && term.trim() && !claimed(term));
}

/**
 * The separate points in a role: its lines, or its sentences when the whole
 * role is one paragraph. The model rewrites these by index.
 */
export function pointsOf(description) {
  const lines = bulletsOf(description);
  return lines.length === 1 ? lines[0].split(/(?<=[.!?])\s+(?=\p{Lu})/u) : lines;
}

// "..., improving service quality": a result tacked on the end.
const CLAIM =
  /,\s+(?:thereby\s+|while\s+|further\s+)?(?:improv|enhanc|boost|increas|optimi[sz]|maximi[sz]|driv|ensur|enabl|support|maintain|foster|facilitat|streamlin|strengthen|accelerat|elevat|reduc|rais|contribut|promot)ing\s.*$/i;

/**
 * The line without a closing result its original never states. The prompt asks
 * for this too, but the model still adds them.
 * ponytail: English only. Other languages rely on the prompt.
 */
function dropClaim(line, original) {
  const claim = line.match(CLAIM)?.[0];
  // A figure in it was already checked against the original.
  if (!claim || /\d/.test(claim)) return line;
  const stems = new Set(tokenize(original).map(stem));
  const words = tokenize(claim).filter(isContent).slice(1);
  if (words.filter((word) => stems.has(stem(word))).length * 2 >= words.length) return line;
  return line.slice(0, -claim.length) + (/\.$/.test(line) ? "." : "");
}

const HELPED = /^(?:help|assist|support|contribut|participat|shadow)/i;
const TOOK_PART = /\b(?:help|assist|support|contribut|participat|shadow|partner|collaborat|work(?:ed|ing)? with)/i;
const LED = /^(?:led|headed|spearheaded|directed|owned|championed)\b/i;
const IN_CHARGE = /\b(?:led|lead|head|direct|own|manag|supervis|oversaw|oversee|ran|run|responsib|in charge|chair|coordinat|organi[sz])/i;

/** "Assisted with audits" is not "Managed audits", and nobody is promoted to "Led". */
const promotes = (line, original) =>
  (HELPED.test(original) && !TOOK_PART.test(line)) || (LED.test(line) && !IN_CHARGE.test(original));

// Stock phrases the prompt bans and the model writes anyway.
const PLAIN = [
  [/\bspearhead(ed|ing)\b/gi, { ed: "led", ing: "leading" }],
  [/\borchestrat(ed|ing)\b/gi, { ed: "ran", ing: "running" }],
  [/\bfacilitat(ed|ing)\b/gi, { ed: "ran", ing: "running" }],
  [/\bleverag(ed|ing)\b/gi, { ed: "used", ing: "using" }],
  [/\bleverage\b/gi, "use"],
  [/\bslash(ed|ing)\b/gi, { ed: "cut", ing: "cutting" }],
  [/\balign(s|ed)? perfectly with\b/gi, "fits"],
  [/\bactionable insights\b/gi, "clear findings"],
];

/** Plain verbs for stock ones, unless the user's own text has them. */
function plainWords(value, own) {
  return PLAIN.reduce((result, [pattern, plain]) => {
    if (own.search(pattern) >= 0) return result;
    return result.replace(pattern, (found, ending) => {
      const word = typeof plain === "string" ? plain : plain[ending.toLowerCase()];
      return /^\p{Lu}/u.test(found) ? word[0].toUpperCase() + word.slice(1) : word;
    });
  }, value);
}

/** Which original each line rewrites, or -1. An original is used only once. */
function sourcesOf(lines, from, originals) {
  const free = new Set(originals.keys());
  return lines.map((line, i) => {
    const given = /^\d+$/.test(String(from?.[i] ?? ""));
    const source = given
      ? Number(from[i])
      : [...free].sort((a, b) => similarity(originals[b], line) - similarity(originals[a], line))[0];
    return free.delete(source) ? source : -1;
  });
}

/** Every figure the CV can back up, including any number of years up to its total. */
function figuresIn(source, extra, now) {
  const known = knownNumbers(
    [
      source.basics.label,
      source.basics.summary,
      ...source.work.flatMap((w) => [w.position, w.company, w.description, yearsOf(w)]),
      ...source.education.flatMap((e) => [e.degree, e.fieldOfStudy, yearsOf(e)]),
      extra,
    ].join("\n"),
  );
  for (let n = 1; n <= (experienceYears(source.work, now) ?? 0); n += 1) known.add(String(n));
  return known;
}

/** The letter without sentences that carry a figure from neither the CV nor the posting. */
export function lockLetter(letter, reference, jobData, now = Date.now()) {
  const source = normalizeCv(reference);
  const known = figuresIn(source, JSON.stringify([source.skills, reference?.certifications ?? [], jobToText(jobData ?? {})]), now);
  return plainWords(String(letter || ""), cvToText(source))
    .split("\n")
    .map((line) => line.split(/(?<=[.!?])\s+/).filter((sentence) => !invents(sentence, known)).join(" "))
    .join("\n");
}

/** Tells whether a line names a skill or posting keyword the CV gives no ground for. */
export function unclaimedChecker(reference, jobData) {
  const claimed = claimedSkillChecker(reference);
  const english = ENGLISH.test(cvToText(reference));
  const stemsOf = (value) => tokenize(value).filter(isContent).map(stem);
  const unsupported = unsupportedTerms(reference, jobData).map(stemsOf).filter((stems) => stems.length);
  return (line) => {
    const stems = new Set(stemsOf(line));
    return (
      skillsNotClaimed(line, claimed, english).length > 0 ||
      unsupported.some((term) => term.every((s) => stems.has(s)))
    );
  };
}

/** False when a rewrite adds a figure, a skill or a bigger role than its original has. */
export const keepsFacts = (line, original, unclaimed, shared = "") =>
  !invents(line, knownNumbers(`${original}\n${shared}`)) && !unclaimed(line) && !promotes(line, original);

/**
 * The user's CV with the model's wording on it. `tailored.work` entries carry
 * the `id` of the role they rewrite, and `from`, the original line behind each
 * bullet. A role the model skipped keeps its own bullets. A bullet with no
 * original behind it is made up, so it goes. A bullet with a figure its original
 * lacks, a skill or posting keyword the CV never claims, or a bigger role than
 * the original describes, goes back to the original wording.
 */
export function lockFacts(tailored, reference, jobData, now = Date.now()) {
  const source = normalizeCv(reference);
  const roles = tailored?.work || [];
  const hasIds = roles.some((w) => /^\d+$/.test(String(w.id ?? "")));
  const unclaimed = unclaimedChecker(reference, jobData);
  const byRole = new Map();
  roles.forEach((w, i) => {
    // Without ids, position is only safe when no role is missing.
    const id = hasIds ? (/^\d+$/.test(String(w.id ?? "")) ? Number(w.id) : -1) : roles.length === source.work.length ? i : -1;
    if (source.work[id] && !byRole.has(id)) byRole.set(id, w);
  });

  const shared = JSON.stringify([source.skills, reference?.certifications ?? []]);
  const used = [];
  const work = source.work.map((role, id) => {
    const originals = pointsOf(role.description);
    // Nothing to reword. Whatever the model wrote here, it made up.
    if (!originals.length) return role;
    const rewritten = bulletsOf(byRole.get(id)?.description);
    const sources = sourcesOf(rewritten, byRole.get(id)?.from, originals);
    const lines = [];
    for (const [i, written] of rewritten.entries()) {
      const original = originals[sources[i]];
      if (!original) continue;
      const line = plainWords(written, original);
      const safe = keepsFacts(line, original, unclaimed, shared) ? dropClaim(line, original) : original;
      // The same point twice, here or under another job. When the user's own CV
      // says it twice, both stay.
      if (used.some((u) => similarity(u.line, safe) >= 0.8 && similarity(u.original, original) < 0.8)) continue;
      used.push({ line: safe, original });
      lines.push(safe);
    }
    return { ...role, description: lines.length ? lines.join("\n") : role.description };
  });

  const everything = figuresIn(source, shared, now);
  const summary = plainWords(String(tailored?.basics?.summary || ""), cvToText(reference))
    .split(/(?<=[.!?])\s+/)
    .filter((sentence) => !invents(sentence, everything) && !unclaimed(sentence))
    .join(" ");

  return {
    basics: {
      ...source.basics,
      label: tailored?.basics?.label || source.basics.label,
      summary: summary || source.basics.summary,
    },
    work,
    education: source.education,
    skills: tailored?.skills?.length ? tailored.skills : source.skills,
  };
}
