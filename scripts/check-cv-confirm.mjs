// Run: node scripts/check-cv-confirm.mjs
import assert from "node:assert/strict";
import { applyConfirmation, gapTerms, readAnswer } from "../lib/cv-confirm.js";
import { unsupportedTerms } from "../lib/cv-facts.js";
import { keepClaimedSkills } from "../lib/skill-guard.js";

const cv = {
  basics: { name: "Ada Obi", summary: "Backend engineer who builds payment systems for online shops." },
  work: [
    {
      company: "Shopline",
      position: "Backend Engineer",
      description: "- Built the checkout service in Node.js for online shops\n- Cut payment errors by a third",
    },
  ],
  education: [],
  skills: [{ category: "Technical skills", skills: ["Node.js", "PostgreSQL"] }],
};
const job = {
  title: "Backend Engineer",
  company: "Acme",
  requirements: ["Experience running services on Kubernetes", "Strong Node.js skills"],
  responsibilities: ["Build and run the payment services for the team"],
  qualifications: [],
  keywords: ["Kubernetes", "Node.js", "Terraform"],
};

// The CV does not show Kubernetes or Terraform, so both are asked about.
assert.deepEqual(gapTerms(cv, job), ["Kubernetes", "Terraform"]);
// An answered term is not asked again, whatever the answer or its casing.
assert.deepEqual(gapTerms(cv, job, [{ term: "kubernetes", answer: "no" }]), ["Terraform"]);
assert.deepEqual(gapTerms(cv, job, [], 1), ["Kubernetes"]);
assert.deepEqual(gapTerms(null, job), []);

// A yes puts the skill and the line on the CV, and leaves the input alone.
const confirmed = applyConfirmation(cv, {
  term: "Kubernetes",
  workIndex: 0,
  line: "Ran the checkout service on Kubernetes across three clusters",
});
assert.deepEqual(confirmed.skills[0].skills, ["Node.js", "PostgreSQL", "Kubernetes"]);
assert.ok(confirmed.work[0].description.endsWith("\n- Ran the checkout service on Kubernetes across three clusters"));
assert.equal(cv.skills[0].skills.length, 2);
assert.equal(cv.work[0].description.split("\n").length, 2);

// After that the guards treat it as the user's own: it is no longer a gap and
// the skill guard keeps it.
assert.deepEqual(unsupportedTerms(confirmed, job), ["Terraform"]);
assert.deepEqual(keepClaimedSkills([{ category: "Skills", skills: ["Kubernetes"] }], confirmed).dropped, []);
assert.deepEqual(keepClaimedSkills([{ category: "Skills", skills: ["Kubernetes"] }], cv).dropped, ["Kubernetes"]);

// No second copy of a skill already listed.
assert.equal(applyConfirmation(confirmed, { term: "kubernetes" }).skills[0].skills.length, 3);
// With several groups and none for skills, the term gets its own group.
const grouped = applyConfirmation(
  { skills: [{ category: "Languages", skills: ["English"] }, { category: "Interests", skills: ["Chess"] }], work: [] },
  { term: "Terraform" },
);
assert.deepEqual(grouped.skills.at(-1), { category: "Additional skills", skills: ["Terraform"] });

// Answers from the client.
assert.deepEqual(readAnswer({ term: " Terraform ", answer: "no" }, 1), {
  term: "Terraform",
  answer: "no",
  workIndex: null,
  line: "",
});
assert.equal(readAnswer({ term: "Terraform", answer: "yes", workIndex: 0, line: "Wrote the modules" }, 1).workIndex, 0);
assert.ok(readAnswer({ term: "Terraform", answer: "yes", workIndex: 3, line: "Wrote the modules" }, 1).error);
assert.ok(readAnswer({ term: "Terraform", answer: "yes", workIndex: 0, line: "short" }, 1).error);
assert.ok(readAnswer({ term: "Terraform", answer: "maybe" }, 1).error);
assert.ok(readAnswer({ term: "x".repeat(81), answer: "yes" }, 1).error);
assert.ok(readAnswer({ term: "", answer: "yes" }, 1).error);

console.log("cv confirm: ok");
