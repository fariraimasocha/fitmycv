// Self check for lib/cv-facts.js, the rewrite count and the job score.
// Run: npm run check:cv-facts
import assert from "node:assert/strict";
import { checkDates, dateProblems, lockFacts, lockLetter, pointsOf, unsupportedTerms } from "../lib/cv-facts.js";
import { isBarelyChanged, rewriteStats } from "../lib/bullet-diff.js";
import { experienceYears, parseCvDate } from "../lib/ats/rules.js";
import { atsReport } from "../lib/ats/score.js";
import { scoreResumeJobMatch } from "../lib/resume-job-match.js";

const NOW = Date.UTC(2026, 11, 30);
const role = (company, startDate, endDate, description = "Did the work") => ({ company, position: `${company} analyst`, startDate, endDate, description });

// The reported bug: the first job's dates on every job, and "Present" lost.
const text = `Acme analyst, Acme April 2022 - Present
Beta analyst, Beta February 2020 - March 2022
Core analyst, Core May 2018 - January 2020
BSc 2017`;
const broken = { work: [role("Acme", "2022-04", ""), role("Beta", "2022-04", ""), role("Core", "2022-04", "")], education: [] };
assert.deepEqual(dateProblems(broken, text).map((p) => p.i), [1, 2]);
const repaired = checkDates(broken, text).work.map((w) => `${w.startDate}|${w.endDate}`);
assert.deepEqual(repaired, ["2022-04|Present", "|", "|"]);

const right = { work: [role("Acme", "2022-04", "Present"), role("Beta", "2020-02", "2022-03"), role("Core", "2018-05", "2020-01")], education: [{ endDate: "2017" }] };
assert.deepEqual(dateProblems(right, text), []);
assert.deepEqual(checkDates(right, text), right);

// Two jobs that really overlap, and year-only, slash, short and foreign dates.
const passes = (raw, ...ranges) =>
  assert.deepEqual(dateProblems({ work: ranges.map(([s, e], i) => role(`C${i}`, s, e)) }, raw), [], raw);
passes("C0 01/2020 - 12/2023 C1 01/2020 - 12/2023", ["2020-01", "2023-12"], ["2020-01", "2023-12"]);
passes("C0 2019 - 2021, C1 2017-2019", ["2019", "2021"], ["2017", "2019"]);
passes("C0 enero 2020 - marzo 2021. C1 février 2018 - août 2019", ["2020-01", "2021-03"], ["2018-02", "2019-08"]);
passes("C0 Mar '20 - 2022", ["2020-03", "2022"]);
passes("no dates in here", ["2020-01", ""]);
// A date the CV never shows.
assert.equal(dateProblems({ work: [role("Acme", "2015-01", "")] }, text).length, 1);
assert.equal(dateProblems({ work: [], education: [{ endDate: "2011" }] }, text).length, 1);

assert.equal(parseCvDate("15 Jan 2020").lo, 2020 * 12);
assert.equal(parseCvDate("01/15/2020").lo, 2020 * 12);
assert.equal(parseCvDate("25/12/2020").lo, 2020 * 12 + 11);
assert.equal(parseCvDate("To date").present, true);
assert.equal(parseCvDate("Summer 2020"), null);
assert.equal(experienceYears(right.work, NOW), 8);
assert.equal(experienceYears([role("A", "2020-01", "2021-12"), role("B", "2020-01", "2021-12")], NOW), 2, "overlap counts once");
assert.equal(experienceYears([role("A", "", "")], NOW), null);

// Tailoring cannot move facts, lose a role or add a figure.
const reference = {
  basics: { name: "Ada", email: "ada@example.com", label: "Analyst", summary: "Analyst." },
  work: [
    role("Acme", "2022-04", "Present", "Cut reporting time from five days to one\nServed 40,000 users"),
    role("Beta", "2020-02", "2022-03", "Trained 15 colleagues on Tableau"),
    role("Core", "2018-05", "2020-01", ""),
  ],
  education: [{ institution: "UCL", degree: "BSc", endDate: "2017" }],
  skills: [{ category: "Tools", skills: ["SQL"] }],
};
const locked = lockFacts(
  {
    basics: { name: "Someone else", email: "x@y.z", label: "Senior Analyst", summary: "Analyst with 7 years in data. Saved $3M for clients." },
    work: [
      { id: 2, startDate: "2022-04", description: "Invented work for a role with no bullets" },
      { id: 0, company: "Wrong", startDate: "2001-01", description: "Shortened reporting from 5 days to 1\nSupported 40K users\nGrew revenue by 300%" },
    ],
    education: [{ institution: "Harvard" }],
  },
  reference,
  null,
  NOW,
);
assert.equal(locked.basics.name, "Ada");
assert.equal(locked.basics.label, "Senior Analyst");
assert.equal(locked.basics.summary, "Analyst with 7 years in data.");
assert.deepEqual(locked.work.map((w) => [w.company, w.startDate, w.endDate]), reference.work.map((w) => [w.company, w.startDate, w.endDate]));
assert.ok(locked.work[0].description.startsWith("Shortened reporting from 5 days to 1\nSupported 40K users"));
assert.ok(!locked.work[0].description.includes("300"), "invented figure kept");
assert.equal(locked.work[1].description, "Trained 15 colleagues on Tableau", "skipped role lost its bullets");
assert.equal(locked.work[2].description, "", "bullets invented for an empty role");
assert.equal(locked.education[0].institution, "UCL");
// Roles without ids and one missing: position cannot be trusted, so nothing moves.
assert.equal(lockFacts({ work: [{ description: "Beta text" }] }, reference, null, NOW).work[0].description, reference.work[0].description);
// A month in the dates does not vouch for a figure.
assert.equal(lockFacts({ work: [{ id: 1, description: "Coached 2 managers on dashboards" }] }, reference, null, NOW).work[1].description, reference.work[1].description);
// The same point twice is kept once.
assert.equal(lockFacts({ work: [{ id: 1, description: "Coached 15 staff on Tableau\nCoached 15 staff on Tableau" }] }, reference, null, NOW).work[1].description, "Coached 15 staff on Tableau");

// One bullet per original line, and none without one.
const beta = (...bullets) =>
  lockFacts({ work: [{ id: 1, from: bullets.map((b) => b[0]), description: bullets.map((b) => b[1]).join("\n") }] }, reference, null, NOW).work[1].description;
assert.equal(beta([0, "Coached 15 colleagues to build Tableau reports"], [1, "Ran stakeholder workshops"], [0, "Led planning sessions"]), "Coached 15 colleagues to build Tableau reports");
// A tool the CV never names, and "15 colleagues" passed off as "15%".
assert.equal(beta([0, "Trained 15 colleagues on Power BI"]), "Trained 15 colleagues on Tableau");
assert.equal(beta([0, "Lifted Tableau use by 15%"]), "Trained 15 colleagues on Tableau");
// A result the original never states is cut. One it does state stays.
assert.equal(beta([0, "Coached 15 colleagues on Tableau, improving overall service quality."]), "Coached 15 colleagues on Tableau.");
const acme = (line) => lockFacts({ work: [{ id: 0, from: [0], description: line }] }, reference, null, NOW).work[0].description;
assert.equal(acme("Automated the weekly pack, reducing reporting time from five days to one"), "Automated the weekly pack, reducing reporting time from five days to one");
// Bullets the user repeats under two jobs are both rewritten, not dropped.
const twice = { work: [role("A", "2020", "2021", "Ran weekly site meetings"), role("B", "2018", "2019", "Ran weekly site meetings")] };
const both = lockFacts({ work: [0, 1].map((id) => ({ id, from: [0], description: "Chaired site meetings every week" })) }, twice, null, NOW).work;
assert.deepEqual(both.map((w) => w.description), ["Chaired site meetings every week", "Chaired site meetings every week"]);
// Posting keywords the CV gives no ground for, however the claim is worded.
const backend = { title: "Backend Engineer", requirements: ["Design and run APIs for the platform"], keywords: ["API", "Node.js", "reporting"] };
const english = { ...reference, basics: { ...reference.basics, summary: "Analyst for the finance team." } };
assert.deepEqual(unsupportedTerms(english, backend), ["API", "Node.js"]);
const forBackend = (line) => lockFacts({ work: [{ id: 1, from: [0], description: line }] }, english, backend, NOW).work[1].description;
assert.equal(forBackend("Launched API services with 15 colleagues"), "Trained 15 colleagues on Tableau");
assert.equal(forBackend("Taught 15 colleagues Tableau reporting"), "Taught 15 colleagues Tableau reporting");
// Helping is not leading.
const helper = { work: [role("Acme", "2020", "2021", "Assisted with admissions and audits\nBuilt the weekly pack")] };
const promoted = (from, line) => lockFacts({ work: [{ id: 0, from: [from], description: line }] }, helper, null, NOW).work[0].description;
assert.equal(promoted(0, "Managed admissions and audits"), "Assisted with admissions and audits");
assert.equal(promoted(0, "Supported admissions and audits"), "Supported admissions and audits");
assert.equal(promoted(1, "Led the weekly pack"), "Built the weekly pack");
// A letter keeps its figures honest too.
assert.equal(
  lockLetter("Dear team,\n\nI trained 15 colleagues. I saved $9M. You ask for 4 years.\n\nAda", reference, { requirements: ["4 years"] }, NOW),
  "Dear team,\n\nI trained 15 colleagues. You ask for 4 years.\n\nAda",
);
assert.equal(promoted(1, "Orchestrated the weekly pack"), "Ran the weekly pack");
assert.ok(lockLetter("Leveraging SQL, I slashed costs.", reference, null, NOW).startsWith("Using SQL, I cut costs."));
assert.equal(lockFacts({ basics: { summary: "Leverage SQL for actionable insights." } }, reference, null, NOW).basics.summary, "Use SQL for clear findings.");
// Translating a CV is not inventing a skill, but a tool still has to be there.
const spanish = { work: [role("Uno", "2020", "2021", "Preparaba la previsión de ventas en Excel")] };
const translated = (line) => lockFacts({ work: [{ id: 0, from: [0], description: line }] }, spanish, null, NOW).work[0].description;
assert.equal(translated("Prepared sales forecasting in Excel"), "Prepared sales forecasting in Excel");
assert.equal(translated("Prepared sales forecasts in Tableau"), spanish.work[0].description);
// A figure from another line of the same role stays with its own line.
assert.ok(!lockFacts({ work: [{ id: 0, from: [0], description: "Cut reporting time for 40,000 users" }] }, reference, null, NOW).work[0].description.includes("40,000"));
assert.equal(lockFacts({ basics: { summary: "Analyst who knows Tableau. Expert in Kubernetes." } }, reference, null, NOW).basics.summary, "Analyst who knows Tableau.");
assert.deepEqual(pointsOf("Ran payroll for 40 staff. Handled audits with Smith and Co."), ["Ran payroll for 40 staff.", "Handled audits with Smith and Co."]);

// Swapping a word is not a rewrite.
const original = "Prepared charts and commentary for the monthly operations review";
assert.ok(isBarelyChanged("Prepared charts and commentary for the monthly operations meeting", [original]));
assert.ok(!isBarelyChanged("Gave team leaders a clear monthly read on operations through charts", [original]));
// The same words in a new order is a rewrite. The same order is not.
const pack = "Automated the monthly regulatory reporting pack with SQL and Python, reducing preparation time from five days to one and removing manual copy errors";
assert.ok(!isBarelyChanged("Cut monthly regulatory reporting preparation from five days to one by automating the pack with SQL and Python, removing manual copy errors", [pack]));
assert.ok(isBarelyChanged("Engineered an automated monthly regulatory reporting pack with SQL and Python, cutting preparation time from five days to one and eliminating manual copy errors", [pack]));
assert.ok(isBarelyChanged(pack, [pack]));
assert.deepEqual(rewriteStats(reference, locked), { total: 3, rewritten: 2 });

// The score follows the job and the writing, and repeats exactly.
const cv = { ...reference, basics: { ...reference.basics, phone: "1", location: "UK" }, work: reference.work.slice(0, 2) };
const job = (title, ...requirements) => ({ title, requirements, responsibilities: [], qualifications: [], keywords: requirements });
const jobs = [job("Data Analyst", "SQL", "Tableau", "reporting"), job("Backend Engineer", "Node.js", "Docker", "SQL"), job("Head Chef", "menu planning", "food safety")];
const scores = jobs.map((j) => atsReport(cv, j, NOW).score);
assert.equal(new Set(scores).size, 3, `scores do not follow the job: ${scores}`);
assert.ok(scores[0] > scores[1] && scores[1] > scores[2], `wrong order: ${scores}`);
assert.deepEqual(atsReport(cv, jobs[0], NOW), atsReport(cv, jobs[0], NOW));
const gutted = { ...cv, work: cv.work.map((w) => ({ ...w, description: "" })) };
assert.ok(atsReport(gutted, jobs[0], NOW).score < scores[0]);
const parts = atsReport(cv, jobs[0], NOW).parts;
assert.equal(parts.length, 5);
assert.equal(Math.round(parts.reduce((sum, p) => sum + p.score * p.weight, 0) / 100), scores[0], "the shown parts do not add up");
assert.ok(!atsReport(cv, jobs[2], NOW).parts.some((p) => p.key === "skills"), "scored skills the posting never named");
const noEmail = { ...cv, basics: { ...cv.basics, email: "" } };
assert.ok(atsReport(noEmail, jobs[0], NOW).score <= 60);

// The employer's name is not a keyword the CV is missing.
assert.ok(!atsReport(cv, { ...jobs[0], company: "Finch Health" }, NOW).coverage.missing.some((t) => /finch|health/.test(t)));

// Whole words only, other scripts, and a company's age is not a requirement.
assert.equal(scoreResumeJobMatch("Work with internal teams", "").experience.jobLevel, null);
assert.equal(scoreResumeJobMatch("30 years in business. 3+ years required", "").experience.requiredYears, 3);
assert.ok(scoreResumeJobMatch("Нужен бухгалтер, бухгалтер", "Опытный бухгалтер").keywords.score > 0);

console.log("cv facts self-check OK");
