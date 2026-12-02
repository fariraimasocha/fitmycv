// "Tell me about yourself" and "Why do you want this job?" drafts, for
// /tell-me-about-yourself-answer.
//
// ponytail: templates, not a model call, the same as the interview questions
// tool. The CV decides the facts (title, years, the result line) and the
// posting decides what to lead with. Anything the CV cannot back becomes a
// bracketed slot for the reader to fill, never an invented claim.
import {
  asSentence,
  extractRoleTitle,
  findResultLines,
  findYearsOfExperience,
  listOf,
  withArticle,
} from "./summary-helpers.js";
import { evidenceFor, postingSkills } from "./interview-questions.js";

export const SLOT_NOW = "[Your current job title and how long you have done this kind of work.]";
export const SLOT_RESULT = "[One result from your work with a number in it.]";
export const SLOT_DRAW = "[One thing in the posting that made you want this job.]";
export const SLOT_COMPANY = "[One thing about the company you checked yourself, such as a product or a recent launch.]";

// "Cut costs by 20%." reads as "cut costs by 20%" mid-sentence. "SQL reports"
// keeps its capital.
function midSentence(line) {
  const text = line.replace(/[.\s]+$/, "");
  return /^[A-Z][a-z]/.test(text) ? text.charAt(0).toLowerCase() + text.slice(1) : text;
}

// "I cut costs" works, "I responsible for costs" does not. Only a line that
// opens with a past tense verb gets "I" in front of it.
// ponytail: "-ed" plus the common irregulars. Anything else is quoted whole.
const IRREGULAR = new Set("built led ran grew cut won made set drove wrote taught sold brought began bought found kept held met paid put sent spent took gave got".split(" "));
function opensWithVerb(line) {
  const first = line.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
  return /^[a-z]{3,}ed$/.test(first) || IRREGULAR.has(first);
}

export function buildIntroAnswer(jobText, resumeText, currentYear) {
  const { title, matched, missing } = postingSkills(jobText, resumeText, currentYear);
  // A CV opens with the person's name, which would read as part of the title.
  const cvTitle = extractRoleTitle(resumeText.trim().split("\n").slice(1).join("\n")).title;
  const years = findYearsOfExperience(resumeText, currentYear);
  const skills = matched.slice(0, 3).map((item) => item.label);
  const result = findResultLines(resumeText, matched.map((item) => item.term))[0] ?? null;
  const role = title ? `this ${title} role` : "this role";

  const now = cvTitle
    ? `I'm ${withArticle(cvTitle)}${years ? ` with ${years.years}+ years of experience` : ""}${
        skills.length ? `, and my work covers ${listOf(skills)}` : ""
      }.`
    : SLOT_NOW;
  const past = !result
    ? SLOT_RESULT
    : opensWithVerb(result)
      ? `A result I'm proud of: I ${midSentence(result)}.`
      : `A result I'm proud of: ${result}`;
  const next = skills.length
    ? `I'm applying for ${role} because it asks for ${listOf(skills)}, which is the work I have been doing and want to keep doing.`
    : `I'm applying for ${role} because ${SLOT_DRAW}`;

  const intro = [
    { id: "now", label: "Present", text: now, slot: now === SLOT_NOW },
    { id: "past", label: "Past", text: past, slot: !result },
    { id: "next", label: "Future", text: next, slot: !skills.length },
  ];

  const top = matched[0] ?? null;
  const proof = top ? evidenceFor(top.term, resumeText) : null;
  const why = [
    top
      ? `The posting asks for ${top.label}, and that is work I already do.`
      : SLOT_DRAW,
    proof ? `For example: ${asSentence(proof)}` : SLOT_RESULT,
    SLOT_COMPANY,
  ];

  return {
    title,
    intro,
    why,
    gaps: missing.slice(0, 3).map((item) => item.label),
    slots: intro.filter((part) => part.slot).length,
  };
}
