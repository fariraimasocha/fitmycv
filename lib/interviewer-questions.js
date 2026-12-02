// Questions to ask the interviewer, picked from a job posting, for
// /questions-to-ask-interviewer.
//
// ponytail: regexes over the posting, no model call. Every posting-specific
// question carries the sentence that triggered it, so the reader can see why
// it is on the list. Add a signal when a real posting shows one is missing.
import { postingSkills } from "./interview-questions.js";

const MAX_SKILL_QUESTIONS = 3;

// Each signal: what to look for in the posting, and the question it earns.
const SIGNALS = [
  {
    id: "remote",
    test: /\b(remote|hybrid|work from home|in[- ]office)\b/i,
    q: "How does the team split time between home and the office, and when do people meet in person?",
  },
  {
    id: "on-call",
    test: /\bon[- ]call\b|\b24\/7\b|\bshifts?\b|\brota\b/i,
    q: "How does the on-call or shift pattern work, and how often would I be on it?",
  },
  {
    id: "travel",
    test: /\btravel\b/i,
    q: "How much travel does this role involve in a normal month?",
  },
  {
    id: "pace",
    test: /fast[- ]paced|wear many hats|dynamic environment|high[- ]growth|ambiguity/i,
    q: "The posting talks about pace. What does a busy week look like, and what gets dropped when work piles up?",
  },
  {
    id: "new-role",
    test: /\bnew(ly)?[- ](created|role|position|team)\b|\bfirst hire\b|\bbuild (out )?the team\b/i,
    q: "Is this a new role? What made the team open it now?",
  },
  {
    id: "manager",
    test: /\breport(s|ing)? (in)?to\b/i,
    q: "How often will I meet the person this role reports to, and how do they like to work?",
  },
  {
    id: "contract",
    test: /\bcontract\b|\btemporary\b|\bfixed[- ]term\b|\bmaternity cover\b/i,
    q: "Is there a chance this contract becomes permanent, and what would decide that?",
  },
  {
    id: "training",
    test: /\b(training|mentor(ing|ship)?|learning budget|career (growth|development|progression))\b/i,
    q: "The posting mentions growth. What has the last person in a role like this moved on to?",
  },
];

const PAY = /[$£€]\s?\d|\bsalary\b|\bcompensation\b|\bpay (range|band)\b|\bper (hour|year|annum)\b|\bOTE\b/i;

/** The first sentence of the posting that matches, cut to a readable length. */
export function sentenceWith(jobText, pattern) {
  const sentence = jobText
    .split(/\n+|(?<=[.!?])\s+/)
    .map((line) => line.replace(/^[\s*•·-]+/, "").trim())
    .find((line) => pattern.test(line));
  if (!sentence) return null;
  return sentence.length > 160 ? `${sentence.slice(0, 157).trim()}...` : sentence;
}

export function generateInterviewerQuestions(jobText, currentYear) {
  // No CV here, so every posting skill lands in `missing`.
  const { title, missing } = postingSkills(jobText, "", currentYear);
  const role = title ? `the ${title}` : "this role";
  const questions = [];

  questions.push({
    id: "90-days",
    kind: "role",
    q: `What would you want ${role} to have done in the first 90 days?`,
    source: null,
  });
  questions.push({
    id: "success",
    kind: "role",
    q: "How will you know after a year that hiring for this role worked?",
    source: null,
  });

  for (const skill of missing.slice(0, MAX_SKILL_QUESTIONS)) {
    questions.push({
      id: `skill-${skill.term}`,
      kind: "skill",
      q: `The posting mentions ${skill.label}. How does the team use it day to day?`,
      source: sentenceWith(jobText, new RegExp(skill.term.split(" ").join("\\W+"), "i")),
    });
  }

  for (const signal of SIGNALS) {
    const source = sentenceWith(jobText, signal.test);
    if (source) questions.push({ id: signal.id, kind: "posting", q: signal.q, source });
  }

  if (!PAY.test(jobText)) {
    questions.push({
      id: "pay",
      kind: "posting",
      q: "What is the pay range for this role?",
      source: "The posting does not give a pay range.",
    });
  }

  questions.push({
    id: "next-steps",
    kind: "close",
    q: "What are the next steps after this interview, and when should I expect to hear back?",
    source: null,
  });

  return { title, questions };
}
