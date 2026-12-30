// Self check for lib/review-fixes.js. Run: npm run check:review-fixes
import assert from "node:assert/strict";
import { anchorSuggestions, applyReviewFixes, canApply, isApplied, isSafeRewrite, reverseFix } from "../lib/review-fixes.js";

const cv = {
  basics: { name: "Ada", summary: "Engineer who likes APIs." },
  work: [
    { company: "Acme", description: "• Built billing – in Go\n• Worked on APIs\n• Fixed bugs" },
    { company: "Beta", description: "Fixed bugs\nCut latency to 300 ms" },
  ],
  certifications: [{ name: "AWS" }],
};
const frozen = structuredClone(cv);

const billing = { original: "Built billing – in Go", rewrite: "Built the billing service in Go" };
const apis = { original: "Worked on APIs", rewrite: "Developed REST APIs" };
const summary = { original: "Engineer who likes APIs.", rewrite: "Engineer focused on APIs." };

// One fix changes one line and keeps its marker.
const one = applyReviewFixes(cv, [billing]);
assert.equal(one.work[0].description, "• Built the billing service in Go\n• Worked on APIs\n• Fixed bugs");
assert.equal(one.work[1], cv.work[1]);
assert.equal(one.certifications, cv.certifications);
assert.ok(isApplied(one, billing) && !isApplied(cv, billing) && !isApplied(one, apis));

// All at once, then undo.
const all = applyReviewFixes(cv, [billing, apis, summary]);
assert.equal(all.basics.summary, summary.rewrite);
assert.ok([billing, apis, summary].every((fix) => isApplied(all, fix)));
assert.deepEqual(applyReviewFixes(all, [billing, apis, summary].map(reverseFix)), frozen);
assert.deepEqual(cv, frozen, "input is not mutated");

// A missing line or a line that appears twice is left alone.
assert.equal(applyReviewFixes(cv, [{ original: "Gone", rewrite: "New" }]), cv);
assert.ok(!canApply(cv, { original: "Fixed bugs", rewrite: "Resolved defects" }));
assert.ok(!canApply(cv, { original: "Worked on APIs", rewrite: null }));

// Blanks and invented numbers are refused.
for (const bad of ["Served X users", "Grew usage by Y %", "Grew by XX%", "Cut cost by x%", "Saved $Xk", "Led [number] people", "Cut 40%", "Linked five services"]) {
  assert.ok(!isSafeRewrite("Worked on the platform", bad), bad);
}
assert.ok(isSafeRewrite("Cut latency to 300 ms", "Reduced response latency to under 300 ms."));
assert.ok(isSafeRewrite("Ran ads on X", "Managed ads on X"));

const [a, repeat, twice, blank, unknown] = anchorSuggestions(cv, [
  // Sanitizing turned the en dash into a comma. It still finds the CV's text.
  { issue: "a", original: "Built billing, in Go", rewrite: "- Built the billing\nservice in Go" },
  { issue: "b", original: "Built billing, in Go", rewrite: "Made billing" },
  { issue: "c", original: "Fixed bugs", rewrite: "Resolved defects" },
  { issue: "d", original: "Worked on APIs", rewrite: "Built APIs for X users" },
  { issue: "e", original: null, rewrite: "Something" },
]);
assert.deepEqual([a.original, a.rewrite], [billing.original, billing.rewrite]);
assert.equal(repeat.rewrite, null);
assert.deepEqual([twice.original, twice.rewrite], [null, null]);
assert.deepEqual([blank.original, blank.rewrite], ["Worked on APIs", null]);
assert.deepEqual([unknown.original, unknown.rewrite], [null, null]);

// A result the line never claimed is cut. One it did claim stays.
const [padded, claimed, only] = anchorSuggestions(
  { work: [{ description: "Helped with bug fixes\nTuned queries, reducing load\nIntegrated APIs" }] },
  [
    { original: "Helped with bug fixes", rewrite: "Fixed bugs across the app, improving overall stability." },
    { original: "Tuned queries, reducing load", rewrite: "Optimized slow queries, reducing load" },
    { original: "Integrated APIs", rewrite: "Integrated APIs, enabling seamless data exchange." },
  ],
);
assert.equal(padded.rewrite, "Fixed bugs across the app.");
assert.equal(claimed.rewrite, "Optimized slow queries, reducing load");
assert.equal(only.rewrite, null, "nothing left once the padding is gone");

console.log("review fixes: ok");
