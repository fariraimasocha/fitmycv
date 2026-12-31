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

// Edits for job terms (lib/term-edits.js): supported ones pass, claims do not.
{
  const { countsInScore, isSkillTerm, missingTerms, safeTermEdits, termsToAsk, termsToWrite } = await import("../lib/term-edits.js");
  const { atsReport } = await import("../lib/ats/score.js");
  const { applyConfirmation } = await import("../lib/cv-confirm.js");
  const mine = {
    basics: { name: "Ada", summary: "Engineer for the web." },
    work: [{ company: "Acme", position: "Engineer", description: "Managed the stakeholders for two launches\nHelped with audits\nFixed the login page" }],
    skills: [{ category: "Tech", skills: ["React"] }],
  };
  const job = { title: "Engineer", requirements: ["Stakeholder management", "Python", "Audio pipeline work for the product"], keywords: ["Stakeholder management", "Python", "Audio pipeline"] };
  const { coverage } = atsReport(mine, job);
  const write = termsToWrite(mine, job, coverage);
  assert.deepEqual(write, ["product", "Stakeholder management"], "general words go into lines");
  const ask = termsToAsk(mine, job, coverage, []);
  assert.ok(["Python", "Audio pipeline", "Stakeholder management"].every((term) => ask.includes(term)), String(ask));
  assert.ok(!termsToAsk(mine, job, coverage, [], [{ terms: ["Stakeholder management"] }]).includes("Stakeholder management"), "an edit covers it");
  assert.ok(!termsToAsk(mine, job, coverage, [{ term: "python", answer: "no" }]).includes("Python"));
  const added = applyConfirmation(mine, { term: "Python" });
  assert.ok(!termsToAsk(added, job, atsReport(added, job).coverage, []).includes("Python"), "a yes leaves the list");

  // Asked once: a yes to everything leaves nothing to ask, however long the posting.
  const long = { title: "Engineer", requirements: ["Work with the team"], keywords: Array.from({ length: 40 }, (_, i) => `Tool${i}`) };
  const all = termsToAsk(mine, long, atsReport(mine, long).coverage, []);
  assert.equal(all.length, 40, "every term is asked in one go");
  const yes = all.reduce((cv, term) => applyConfirmation(cv, { term }), mine);
  assert.deepEqual(termsToAsk(yes, long, atsReport(yes, long).coverage, []), [], "nothing comes back");
  // A term the score does not count is said to add nothing, and adds nothing.
  const quiet = all.filter((term) => !countsInScore(term, atsReport(mine, long).coverage));
  const withQuiet = quiet.reduce((cv, term) => applyConfirmation(cv, { term }), mine);
  assert.ok(quiet.length > 0 && quiet.length < all.length, `some count, some do not: ${quiet.length}`);
  assert.equal(atsReport(withQuiet, long).score, atsReport(mine, long).score, "uncounted terms add no points");
  assert.ok(countsInScore("Python", coverage) && !countsInScore("Fortran", coverage));

  const stake = "Managed the stakeholders for two launches";
  const terms = [...write, "Audio pipeline"];
  const edit = (original, rewrite) => safeTermEdits(mine, job, [{ original, rewrite }], terms);
  assert.deepEqual(edit(stake, "Led stakeholder management for two launches"), [
    { original: stake, rewrite: "Led stakeholder management for two launches", terms: ["Stakeholder management"] },
  ]);
  assert.deepEqual(edit("Fixed the login page", "Fixed the audio pipeline login page"), [], "unsupported term");
  assert.deepEqual(edit("Helped with audits", "Led stakeholder management of audits"), [], "bigger role");
  assert.deepEqual(edit(stake, "Ran stakeholder management for 9 launches"), [], "new number");
  assert.deepEqual(edit("Fixed the login page", "Repaired the login page"), [], "adds no term");
  assert.deepEqual(edit("Fixed the login page", "Product login page fixed"), [], "opens with the term");

  const counted = { ...mine, work: [{ ...mine.work[0], description: "Fixed the login page and cut errors by 20%" }] };
  const line = counted.work[0].description;
  assert.deepEqual(safeTermEdits(counted, job, [{ original: line, rewrite: "Fixed the product login page" }], write), [], "lost number");
  assert.equal(safeTermEdits(counted, job, [{ original: line, rewrite: "Fixed the product login page and cut errors by 20%" }], write).length, 1);

  // Every word the score counts as missing can be reached: a skill to tick or a word for a line.
  const missing = missingTerms(job, coverage);
  for (const term of missing.filter((t) => isSkillTerm(t, job))) {
    const after = applyConfirmation(mine, { term });
    assert.ok(atsReport(after, job).score > atsReport(mine, job).score, `${term} raises the score`);
    assert.ok(!missingTerms(job, atsReport(after, job).coverage).includes(term), `${term} leaves the list`);
  }
}

console.log("term edits: ok");
