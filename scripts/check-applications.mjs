// Self check for the pipeline numbers and input cleaning in lib/applications.js.
//
// Run: npm run check:applications

import assert from "node:assert/strict";
import {
  STAGE_WAIT_DAYS,
  computeInsights,
  computeTimeline,
  daysInStage,
  followUpDateFor,
  followUpDraft,
  goneQuiet,
  pickApplicationFields,
} from "../lib/applications.js";

const history = (...stages) => stages.map((status) => ({ status }));

const apps = [
  { status: "evaluated", statusHistory: history("evaluated") },
  { status: "applied", statusHistory: history("evaluated", "applied") },
  { status: "interviewing", statusHistory: history("evaluated", "applied", "interviewing") },
  // Rejected after screening still counts as having reached screening
  { status: "rejected", statusHistory: history("evaluated", "applied", "screening", "rejected") },
  { status: "offer", statusHistory: history("evaluated", "applied", "screening", "interviewing", "offer") },
  // Notes sit in the same timeline and must not move the funnel
  { status: "applied", statusHistory: [...history("evaluated", "applied"), { kind: "note", status: "offer", note: "Called" }] },
];

const insights = computeInsights(apps);
assert.deepEqual(
  insights.funnel.map((f) => f.reached),
  [6, 5, 3, 2, 1],
);
assert.equal(insights.applied, 5);
assert.equal(insights.responseRate, 60);
assert.equal(insights.interviews, 2);
assert.equal(insights.offers, 1);
assert.equal(insights.rejected, 1);
assert.equal(insights.funnel[1].conversion, 83);
assert.equal(insights.funnel[0].conversion, null);

const empty = computeInsights([]);
assert.equal(empty.responseRate, 0);
assert.ok(empty.funnel.every((f) => f.reached === 0 && f.share === 0));

// Wednesday 16 Sep 2026, noon local time
const now = new Date(2026, 8, 16, 12).getTime();
const timeline = computeTimeline(
  [
    new Date(2026, 8, 14), // this week
    new Date(2026, 8, 16, 9), // this week
    new Date(2026, 7, 26), // three weeks back
    new Date(2026, 3, 1), // outside the window
    "not a date",
  ],
  now,
);
assert.equal(timeline.length, 8);
assert.equal(timeline[7].count, 2);
assert.equal(timeline[4].count, 1);
assert.equal(timeline.reduce((sum, b) => sum + b.count, 0), 3);

// Input cleaning at the API boundary
const picked = pickApplicationFields({
  jobTitle: "  Engineer  ",
  jobUrl: "javascript:alert(1)",
  tags: ["remote", " remote ", "", "fintech"],
  contacts: [{ name: "" }, { name: "Sam", email: "sam@example.com", extra: true }],
  userId: "someone-else",
  archived: "yes",
});
assert.equal(picked.jobTitle, "Engineer");
assert.equal(picked.jobUrl, "", "non http links are refused");
assert.deepEqual(picked.tags, ["remote", "fintech"]);
assert.deepEqual(picked.contacts, [{ name: "Sam", role: "", kind: "", email: "sam@example.com", phone: "" }]);
assert.ok(!("userId" in picked), "unknown keys are dropped");
assert.ok(!("archived" in picked), "archived must be a real boolean");
assert.equal(pickApplicationFields({ jobUrl: "https://jobs.example.com/1" }).jobUrl, "https://jobs.example.com/1");

// Gone quiet: days are counted from the newest entry for the current stage.
const day = 864e5;
const at = Date.UTC(2026, 8, 30);
const quiet = {
  status: "screening",
  jobTitle: "Data Analyst",
  jobCompany: "Acme",
  appliedAt: new Date(at - 40 * day),
  contacts: [{ name: "Sam Jones" }],
  statusHistory: [
    { status: "applied", date: new Date(at - 40 * day) },
    { status: "screening", date: new Date(at - 30 * day) },
    { status: "screening", date: new Date(at - 18 * day) },
    { kind: "note", date: new Date(at - day), note: "Called" },
  ],
};
assert.equal(daysInStage(quiet, at), 18, "a note does not restart the count");
assert.equal(goneQuiet(quiet, at), true);
assert.equal(goneQuiet(quiet, at - day), false, "one day short of the wait");
assert.equal(goneQuiet({ ...quiet, archived: true }, at), false);
assert.equal(goneQuiet({ status: "evaluated", createdAt: new Date(0) }, at), false, "saved jobs have no wait");
assert.equal(daysInStage({ status: "applied", appliedAt: new Date(at - 3 * day) }, at), 3, "falls back to appliedAt");
assert.equal(daysInStage({ status: "applied" }, at), null);
assert.equal(followUpDateFor("applied", at).getTime(), at + STAGE_WAIT_DAYS.applied * day);
assert.equal(followUpDateFor("rejected", at), null);

const draft = followUpDraft(quiet, { name: "Ada Obi" });
assert.ok(draft.startsWith("Hi Sam,"), "greets the first contact by first name");
assert.ok(draft.includes("Data Analyst role at Acme"));
assert.ok(draft.endsWith("Thank you,\nAda Obi"));
const first = followUpDraft({ ...quiet, status: "applied", contacts: [] }, {});
assert.ok(first.startsWith("Hello,") && first.includes("on 21 August"), "names the day you applied");
assert.ok(first.endsWith("Thank you,"), "no blank name line");
assert.equal(followUpDraft({ ...quiet, status: "evaluated" }), "", "nothing to chase before you apply");
assert.ok(!/[\u2013\u2014]|--/.test(draft + first), "no dashes in the draft");

console.log("applications self-check OK");
