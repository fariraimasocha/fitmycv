// Self check for the interview debrief cleaner in lib/debrief.js.
//
// Run: npm run check:debrief

import assert from "node:assert/strict";
import {
  DEBRIEF_TAG,
  MAX_DEBRIEF_CHARS,
  MAX_DEBRIEF_ROWS,
  MAX_QUESTION_CHARS,
  cleanDebrief,
  debriefStories,
  hadInterview,
} from "../lib/debrief.js";

const rows = cleanDebrief({
  questions: [
    { question: "  Tell me about a conflict.  ", answer: " I spoke to them. ", change: "Name the result." },
    { question: "", answer: "No question, so this row goes." },
    { question: 42, answer: "Not a string." },
    null,
    { question: "q".repeat(MAX_QUESTION_CHARS + 20), answer: "a".repeat(MAX_DEBRIEF_CHARS + 20), isPremium: true },
  ],
  userId: "someone else",
});
assert.equal(rows.length, 2);
assert.deepEqual(rows[0], { question: "Tell me about a conflict.", answer: "I spoke to them.", change: "Name the result." });
assert.equal(rows[1].question.length, MAX_QUESTION_CHARS);
assert.equal(rows[1].answer.length, MAX_DEBRIEF_CHARS);
assert.equal(rows[1].change, "");
assert.deepEqual(Object.keys(rows[1]).sort(), ["answer", "change", "question"]);

// Too many rows are cut, and a body that is not a list of questions gives nothing.
const many = Array.from({ length: 40 }, (_, i) => ({ question: `Question ${i}` }));
assert.equal(cleanDebrief({ questions: many }).length, MAX_DEBRIEF_ROWS);
assert.deepEqual(cleanDebrief(null), []);
assert.deepEqual(cleanDebrief({ questions: "nope" }), []);

// Stories take the job from the application, not from the request.
const now = new Date("2026-12-30T10:00:00Z");
const stories = debriefStories(rows, { jobTitle: "Engineer", jobCompany: "Acme" }, now);
assert.equal(stories.length, 2);
assert.equal(stories[0].title, "Tell me about a conflict.");
assert.equal(stories[0].action, "I spoke to them.");
assert.equal(stories[0].reflection, "Name the result.");
assert.deepEqual(stories[0].tags, [DEBRIEF_TAG]);
assert.deepEqual(stories[0].usedFor, [{ jobTitle: "Engineer", company: "Acme", date: now }]);

// The form shows once an interview happened, even if the job was later lost.
assert.equal(hadInterview({ status: "interviewing" }), true);
assert.equal(hadInterview({ status: "offer" }), true);
assert.equal(hadInterview({ status: "applied", statusHistory: [{ status: "applied" }] }), false);
assert.equal(
  hadInterview({ status: "rejected", statusHistory: [{ status: "interviewing" }, { kind: "stage", status: "rejected" }] }),
  true
);
assert.equal(hadInterview({ status: "rejected", statusHistory: [{ kind: "note", status: "interviewing" }] }), false);
assert.equal(hadInterview(null), false);

console.log("debrief self-check OK");
