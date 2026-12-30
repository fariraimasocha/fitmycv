// npm run check:auto-submit
// No network and no browser: the rules that decide whether, what and how often.
import assert from "node:assert/strict";
import { RETRYABLE, readOutcome, submitAllowed, submitBlocker, submitLimits, submitTask } from "../lib/auto-submit-rules.js";

const env = { BROWSER_USE_API_KEY: "k", AUTO_SUBMIT_USERS: "u1, Tester@Example.com" };
assert.equal(submitAllowed({ id: "u1" }, env), true);
assert.equal(submitAllowed({ id: "u2", email: "tester@example.com" }, env), true);
assert.equal(submitAllowed({ id: "u2", email: "other@example.com" }, env), false);
assert.equal(submitAllowed({ id: "u1" }, { AUTO_SUBMIT_USERS: "u1" }), false, "no key, no submits");
assert.equal(submitAllowed({ id: "u1" }, { BROWSER_USE_API_KEY: "k" }), false, "an empty list allows nobody");
assert.equal(submitAllowed({}, env), false);
assert.deepEqual(submitLimits({}), { perDay: 5, maxCostUsd: 0.5 });
assert.deepEqual(submitLimits({ AUTO_SUBMIT_DAILY_CAP: "0", AUTO_SUBMIT_MAX_USD: "x" }), { perDay: 5, maxCostUsd: 0.5 });

const ready = (id, more) => ({ id, label: id, type: "text", kind: "other", required: true, status: "ready", answer: "a", ...more });
const app = (more = {}, fields = [ready("q")]) => ({ status: "evaluated", tailoredCVId: "cv", form: { source: "greenhouse", fields }, ...more });
assert.equal(submitBlocker(app()), null);
assert.equal(submitBlocker(app({ status: "applied" })), "applied");
assert.equal(submitBlocker(app({ tailoredCVId: null })), "no_cv");
assert.equal(submitBlocker(app({ form: { source: "workable", fields: [] } })), "unsupported");
assert.equal(submitBlocker(app({}, [ready("q", { status: "draft" })])), "unanswered", "a draft needs the user's yes");
assert.equal(submitBlocker(app({}, [ready("q", { status: "needs_you" })])), "unanswered");
assert.equal(submitBlocker(app({}, [ready("q", { required: false, status: "draft" })])), null);
assert.equal(submitBlocker(app({}, [ready("cl", { type: "file", kind: "coverLetter" })])), "file");
for (const state of ["running", "confirmed", "already_applied", "unconfirmed"]) assert.equal(submitBlocker(app({ submission: { state } })), state);
for (const state of RETRYABLE) assert.equal(submitBlocker(app({ submission: { state } })), null);

const task = submitTask({
  jobUrl: "https://job-boards.greenhouse.io/a/jobs/1",
  filename: "cv.pdf",
  fields: [ready("Name", { answer: "Ada" }), ready("Draft one", { status: "draft", answer: "secret draft" }), ready("Race", { status: "optional", answer: null })],
});
assert.ok(task.includes('"answer": "Ada"') && !task.includes("secret draft") && !task.includes('"Race"'), "only confirmed answers are sent");

const done = (outcome) => readOutcome({ status: "completed", output: { outcome, detail: "x" }, totalCostUsd: "0.12" });
assert.deepEqual(done("CONFIRMED"), { state: "confirmed", detail: "x", costUsd: 0.12 });
assert.equal(done("PARKED").state, "parked");
assert.equal(done("SENT!!").state, "unconfirmed", "an unknown word is not a success");
assert.equal(readOutcome({ status: "failed", output: { outcome: "PARKED" } }).state, "unconfirmed", "a crashed run proves nothing");
assert.equal(readOutcome({ status: "completed", result: '{"outcome":"ALREADY_APPLIED"}' }).state, "already_applied");
assert.equal(readOutcome({ status: "completed", result: "All done, CONFIRMED" }).state, "unconfirmed");
assert.equal(readOutcome(null).state, "unconfirmed");

console.log("auto-submit self-check OK");
