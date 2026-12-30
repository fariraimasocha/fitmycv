// Interview debrief. After a real interview the user writes down what was
// asked, what they said and what they would change. Each question becomes a
// story in the story bank, so the next interview starts from real questions.

export const MAX_DEBRIEF_ROWS = 10;
export const MAX_QUESTION_CHARS = 300;
export const MAX_DEBRIEF_CHARS = 2000;
export const DEBRIEF_TAG = "debrief";

const text = (value, cap) => (typeof value === "string" ? value.trim().slice(0, cap) : "");

/** Rows with a question, trimmed and capped. Anything else in the body is dropped. */
export function cleanDebrief(body) {
  const rows = Array.isArray(body?.questions) ? body.questions : [];
  return rows
    .slice(0, MAX_DEBRIEF_ROWS * 5)
    .map((row) => ({
      question: text(row?.question, MAX_QUESTION_CHARS),
      answer: text(row?.answer, MAX_DEBRIEF_CHARS),
      change: text(row?.change, MAX_DEBRIEF_CHARS),
    }))
    .filter((row) => row.question)
    .slice(0, MAX_DEBRIEF_ROWS);
}

/**
 * One story per question. The question is the title, the answer given is the
 * action, and what the user would change is the reflection. The job comes from
 * the application on the server, never from the request.
 */
export function debriefStories(rows, application, now) {
  return rows.map((row) => ({
    title: row.question,
    situation: "",
    task: "",
    action: row.answer,
    result: "",
    reflection: row.change,
    tags: [DEBRIEF_TAG],
    usedFor: [{ jobTitle: application.jobTitle || "", company: application.jobCompany || "", date: now }],
  }));
}

/** True once the application has reached an interview, including one that later ended. */
export function hadInterview(application) {
  const reached = (status) => status === "interviewing" || status === "offer";
  return (
    reached(application?.status) ||
    (application?.statusHistory ?? []).some((entry) => (entry.kind ?? "stage") === "stage" && reached(entry.status))
  );
}
