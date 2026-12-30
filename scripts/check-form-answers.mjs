// Self check for the saved form answers cleaner in lib/form-answers.js.
//
// Run: npm run check:form-answers

import assert from "node:assert/strict";
import { FORM_TOPICS, MAX_ANSWER_CHARS, cleanFormAnswers } from "../lib/form-answers.js";

const cleaned = cleanFormAnswers({
  rightToWork: "  Yes, in the UK.  ",
  salary: "",
  noticePeriod: 30,
  startDate: "x".repeat(MAX_ANSWER_CHARS + 50),
  isPremium: "true",
});
assert.deepEqual(Object.keys(cleaned).sort(), ["rightToWork", "startDate"]);
assert.equal(cleaned.rightToWork, "Yes, in the UK.");
assert.equal(cleaned.startDate.length, MAX_ANSWER_CHARS);
assert.deepEqual(cleanFormAnswers(null), {});
assert.deepEqual(cleanFormAnswers("nope"), {});
assert.equal(FORM_TOPICS.length, 6);

console.log("form answers self-check OK");
