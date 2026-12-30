// Self check for the cover letter checking pass in lib/letter-audit.js.
//
// Run: npm run check:letter-audit

import assert from "node:assert/strict";
import { LETTER_WORD_LIMIT, letterEvidence, trimLetter, unbackedClaims } from "../lib/letter-audit.js";

const cv = {
  basics: { name: "Ada Moyo", summary: "Data analyst with a background in retail reporting." },
  work: [
    {
      position: "Data Analyst",
      company: "Acme Retail",
      description:
        "Built weekly sales dashboards in Power BI for 12 store managers\nCleaned supplier pricing data with SQL and Excel\nTrained new analysts on the reporting process",
    },
  ],
  education: [],
  skills: [{ name: "Tools", keywords: ["SQL", "Excel", "Power BI"] }],
};

const letter = [
  "Dear Hiring Manager,",
  "",
  "I am writing to apply for the Python Developer role at Northwind, where careful reporting matters.",
  "",
  "At Acme Retail I built weekly sales dashboards in Power BI that store managers used every Monday. I also cleaned supplier pricing data with SQL before each review. I have used Kubernetes to deploy services for a large platform team.",
  "",
  "I would welcome the chance to talk about how I can help your team.",
  "",
  "Sincerely,",
  "Ada Moyo",
].join("\n");

// Evidence: the two sentences that reword CV lines, each line once, with its role.
const evidence = letterEvidence(letter, cv);
assert.equal(evidence.length, 2);
assert.match(evidence[0].line, /^Built weekly sales dashboards/);
assert.equal(evidence[0].role, "Data Analyst, Acme Retail");
assert.match(evidence[0].sentence, /store managers used every Monday/);
assert.match(evidence[1].line, /^Cleaned supplier pricing data/);
assert.deepEqual(letterEvidence(letter, {}), []);
assert.deepEqual(letterEvidence("", cv), []);

// Claims: Kubernetes is not on the CV. Python is only the job title.
const claims = unbackedClaims(letter, cv, "Python Developer");
assert.equal(claims.length, 1);
assert.match(claims[0].sentence, /Kubernetes/);
assert.equal(claims[0].terms.length, 1);
assert.equal(unbackedClaims(letter, cv).length, 2);

// Trim: a short letter is left alone.
assert.equal(trimLetter(letter, cv), letter);

// A long letter loses its weakest sentences and keeps its frame.
const filler = "The weather across the northern valleys remained pleasantly unremarkable throughout that entire autumn season.";
const long = letter.replace(
  "I also cleaned",
  `${Array.from({ length: 30 }, () => filler).join(" ")} I also cleaned`,
);
assert.ok(long.split(/\s+/).length > LETTER_WORD_LIMIT);
const trimmed = trimLetter(long, cv);
assert.ok(trimmed.split(/\s+/).length <= LETTER_WORD_LIMIT);
assert.ok(trimmed.startsWith("Dear Hiring Manager,\n\nI am writing to apply"));
assert.ok(trimmed.endsWith("help your team.\n\nSincerely,\nAda Moyo"));
assert.match(trimmed, /built weekly sales dashboards/);
assert.match(trimmed, /cleaned supplier pricing data/);
// A paragraph never loses its last sentence.
const one = ["Dear team,", "", `${Array.from({ length: 40 }, () => filler).join(" ")}`, "", "Sincerely,", "Ada"].join("\n");
assert.ok(trimLetter(one, cv).includes(filler));
assert.equal(trimLetter(null, cv), "");

console.log("letter audit self-check OK");
