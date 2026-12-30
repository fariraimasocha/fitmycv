// Job fit score, worked out by code. The model only labels each posting line
// as met, partial or missing (app/api/job/evidence). This file does the maths,
// so the same labels always give the same score and the card can show how.
//
// Three rules:
//   1. Things a CV cannot show (right to work, where you live) leave the
//      score. They are handed back as "check this yourself".
//   2. A required degree the CV does not show caps the score.
//   3. Pay is never graded. There is no market data here to grade it against.

export const MAX_LINES = 15;
export const DEGREE_CAP = 3;

const POINTS = { met: 1, partial: 0.5, missing: 0 };
const REQUIREMENT_WEIGHT = 2;
const QUALIFICATION_WEIGHT = 1;
const OPTIONAL_WEIGHT = 0.5;

const OPTIONAL = /\b(preferred|nice to have|a plus|bonus|desirable|ideally|advantage(ous)?|not required)\b/i;
const EQUIVALENT = /\bequivalent\b/i;
const DEGREE = /\b(bachelor'?s?|master'?s?|ph\.?d|doctorate|degree|b\.?sc|m\.?sc|mba|diploma)\b/i;
const AUTHORIZATION =
  /\b(work authori[sz]ation|right to work|(eligible|authori[sz]ed|legally able|permitted) to work|work permit|visa|sponsorship|security clearance|citizen(ship)?|permanent resident)\b/i;
const LOCATION =
  /\b(on[- ]?site|relocat\w*|must (live|reside|be based|be located)|based in|located in|in[- ]office|commut\w*|hybrid (role|work|working|schedule|position|model))\b/i;

const GRADES = [
  [4.7, "A+"],
  [4.3, "A"],
  [3.9, "B+"],
  [3.5, "B"],
  [3.1, "C+"],
  [2.7, "C"],
  [2, "D"],
];

export function gradeFor(score) {
  return GRADES.find(([min]) => score >= min)?.[1] ?? "F";
}

function kindOf(line) {
  if (AUTHORIZATION.test(line)) return "authorization";
  if (LOCATION.test(line)) return "location";
  if (DEGREE.test(line)) return "degree";
  return "";
}

// Pairs each posting line with its label. Lists are index aligned with the
// evidence route, which reads the first MAX_LINES of each.
function linesOf(list, labels, weight) {
  return (Array.isArray(list) ? list : [])
    .slice(0, MAX_LINES)
    .map((text, i) => ({
      text: String(text ?? ""),
      status: labels?.[i]?.status,
      weight: OPTIONAL.test(String(text ?? "")) ? OPTIONAL_WEIGHT : weight,
    }))
    .filter((line) => line.text && line.status in POINTS);
}

// Returns null when no line can be counted: no score beats a guessed one.
export function fitScore(jobData, evidence) {
  const lines = [
    ...linesOf(jobData?.requirements, evidence?.requirements, REQUIREMENT_WEIGHT),
    ...linesOf(jobData?.qualifications, evidence?.qualifications, QUALIFICATION_WEIGHT),
  ];

  const counts = { met: 0, partial: 0, missing: 0, unknown: 0, total: 0 };
  const checks = [];
  let cap = null;
  let points = 0;
  let total = 0;

  for (const line of lines) {
    const kind = kindOf(line.text);
    const required = line.weight > OPTIONAL_WEIGHT;

    // A CV rarely states these. When it does not, the honest answer is
    // "unknown", not "missing".
    if ((kind === "authorization" || kind === "location") && line.status !== "met") {
      counts.unknown += 1;
      checks.push({ kind, line: line.text });
      continue;
    }

    if (kind === "degree" && required && line.status === "missing" && !EQUIVALENT.test(line.text) && !cap) {
      cap = { kind, line: line.text };
    }

    counts[line.status] += 1;
    counts.total += 1;
    points += POINTS[line.status] * line.weight;
    total += line.weight;
  }

  if (!total) return null;

  const raw = Math.round((1 + 4 * (points / total)) * 10) / 10;
  const globalScore = cap ? Math.min(raw, DEGREE_CAP) : raw;

  return {
    globalScore,
    globalGrade: gradeFor(globalScore),
    counts,
    cap,
    checks,
    pay: typeof jobData?.salary === "string" ? jobData.salary.trim().slice(0, 120) : "",
  };
}
