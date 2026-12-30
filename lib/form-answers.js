// Answers to the questions application forms repeat. Saved once on the user,
// shown with copy buttons in the submission pack.

export const FORM_TOPICS = ["rightToWork", "sponsorship", "relocation", "salary", "noticePeriod", "startDate"];
export const MAX_ANSWER_CHARS = 300;

/** Keeps known topics with a non-empty string answer, trimmed and capped. Anything else is dropped. */
export function cleanFormAnswers(body) {
  const out = {};
  for (const topic of FORM_TOPICS) {
    const value = body?.[topic];
    if (typeof value !== "string") continue;
    const answer = value.trim().slice(0, MAX_ANSWER_CHARS);
    if (answer) out[topic] = answer;
  }
  return out;
}
