// Run: node scripts/check-fit-score.mjs
import assert from "node:assert/strict";
import { fitScore, gradeFor, DEGREE_CAP } from "../lib/fit-score.js";

const label = (...statuses) => statuses.map((status) => ({ status, quote: "" }));

// Everything shown is a 5, nothing shown is a 1.
assert.equal(
  fitScore({ requirements: ["React", "Node"] }, { requirements: label("met", "met") }).globalScore,
  5,
);
assert.equal(
  fitScore({ requirements: ["React", "Node"] }, { requirements: label("missing", "missing") }).globalScore,
  1,
);

// Requirements count double: one met requirement against one missing
// qualification is 2 of 3 points.
const mixed = fitScore(
  { requirements: ["React"], qualifications: ["Kubernetes"] },
  { requirements: label("met"), qualifications: label("missing") },
);
assert.equal(mixed.globalScore, 3.7);
assert.equal(mixed.globalGrade, "B");

// Right to work and location leave the score and come back as checks.
const unknowns = fitScore(
  { requirements: ["React", "Must have the right to work in the UK", "Based in London, on-site"] },
  { requirements: label("met", "missing", "missing") },
);
assert.equal(unknowns.globalScore, 5);
assert.equal(unknowns.counts.unknown, 2);
assert.deepEqual(
  unknowns.checks.map((c) => c.kind),
  ["authorization", "location"],
);

// A required degree the CV does not show caps the score.
const capped = fitScore(
  { requirements: ["React", "Node", "SQL", "AWS", "Bachelor's degree in Computer Science"] },
  { requirements: label("met", "met", "met", "met", "missing") },
);
assert.equal(capped.globalScore, DEGREE_CAP);
assert.equal(capped.cap.kind, "degree");

// "Or equivalent experience" and "preferred" are not hard blockers.
for (const line of ["Bachelor's degree or equivalent experience", "Master's degree preferred"]) {
  const soft = fitScore(
    { requirements: ["React", "Node", "SQL", "AWS", line] },
    { requirements: label("met", "met", "met", "met", "missing") },
  );
  assert.equal(soft.cap, null, line);
  assert.ok(soft.globalScore > DEGREE_CAP, line);
}

// No labels, no score.
assert.equal(fitScore({ requirements: ["React"] }, null), null);
assert.equal(fitScore({ requirements: ["React"] }, { requirements: [{ status: "banana" }] }), null);
assert.equal(fitScore({}, {}), null);

// Pay is passed through, never graded.
assert.equal(
  fitScore({ requirements: ["React"], salary: " $100k " }, { requirements: label("met") }).pay,
  "$100k",
);

assert.equal(gradeFor(5), "A+");
assert.equal(gradeFor(1), "F");

console.log("fit score: ok");
