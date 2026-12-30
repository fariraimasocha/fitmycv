// Runs made-up CVs through the real upload and tailor routes, with real model
// calls, and checks the facts that come out the other end: dates, roles,
// numbers, how far bullets moved, and whether the score follows the job.
//
//   npm run eval:cv-flow -- [--out=file] [--cvs=2] [--pause=45] [--full]
//
// One request at a time with a pause between, because live users share the
// same Groq limit per minute and per day. --full tries every CV on every job.
//
// Auth, the rate limit, the database and its models are stand-ins, so nothing
// is ever read from or written to MongoDB. It spends the Groq allowance.
import { registerHooks } from "node:module";
import { writeFileSync } from "node:fs";
import { resolve as resolvePath } from "node:path";
import { pathToFileURL } from "node:url";

const arg = (name, fallback) =>
  process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const ROOT = resolvePath(".");
const PAUSE_MS = Number(arg("pause", 45)) * 1000;
const FULL = process.argv.includes("--full");

// Groq only: no other paid service is called from here.
delete process.env.JEV;
delete process.env.DEEPSEEK_API_KEY;
delete process.env.MONGODB_URI;

const stub = (code) => `data:text/javascript,${encodeURIComponent(code)}`;
const MODEL = stub(`
  const q = { select: () => q, lean: async () => null };
  export default { create: async (d) => ({ ...d, _id: "test" }), findById: () => q, findOne: () => q };`);
const STUBS = {
  "@/lib/auth": stub(`export const auth = async () => ({ user: { id: "test", isPremium: true } });`),
  "@/lib/rate-limit": stub(`export const groqRateLimited = async () => false; export const tooManyRequests = () => {};`),
  "@/utils/connect": stub(`export const connectDB = async () => {}; export const defineModel = () => ({});`),
};
registerHooks({
  resolve(specifier, context, next) {
    if (STUBS[specifier]) return { url: STUBS[specifier], shortCircuit: true };
    if (specifier.startsWith("@/models/")) return { url: MODEL, shortCircuit: true };
    if (specifier.startsWith("@/")) {
      const path = specifier.slice(2);
      return next(pathToFileURL(`${ROOT}/${path}${/\.\w+$/.test(path) ? "" : ".js"}`).href, context);
    }
    return next(specifier, context);
  },
});

const HEAD = (name, title) =>
  `${name}\n${title}\nAustin, TX | +1 555 0142 | ${name.split(" ")[0].toLowerCase()}@example.com | linkedin.com/in/example\n\n`;

// `dates` is what a careful person would copy out, role by role, in order.
const CVS = [
  {
    id: "simple",
    dates: ["2022-03|Present", "2019-06|2022-02", "2017-08|2019-05"],
    text: `${HEAD("Dana Reyes", "Operations Manager")}SUMMARY
Operations manager with eight years running warehouse and fulfilment teams.
EXPERIENCE
Operations Manager
Northwind Logistics, Austin, TX
March 2022 - Present
- Manage a team of 24 across two shifts and a 90,000 sq ft warehouse
- Cut order picking errors by 31% by redesigning the bin layout
- Responsible for weekly reports to senior leadership on throughput
Warehouse Supervisor
Cobalt Supply, Denver, CO
June 2019 - February 2022
- Supervised 12 pickers and handled shift scheduling
- Introduced a cycle count programme that lifted stock accuracy from 92% to 99%
Logistics Coordinator
Bright Harbor, Denver, CO
August 2017 - May 2019
- Booked carriers and tracked 150 shipments a week
- Worked with customer service to resolve delivery complaints
EDUCATION
BSc Business Administration, University of Colorado, 2017
SKILLS
Inventory management, Excel, SAP, Team leadership, Scheduling, Lean`,
  },
  {
    // Long bullets and full month names.
    id: "long-bullets",
    dates: ["2022-04|Present", "2020-02|2022-03", "2018-05|2020-01"],
    text: `${HEAD("Sam Okoro", "Data Analyst")}PROFESSIONAL SUMMARY
Data analyst with eight years turning operational data into decisions for finance and product teams.
WORK EXPERIENCE
Senior Data Analyst, Meridian Bank April 2022 – Present
• Built and maintain 18 Power BI dashboards used by finance and risk teams to monitor daily lending performance across four regions
• Automated the monthly regulatory reporting pack with SQL and Python, reducing preparation time from five days to one and removing manual copy errors
• Partner with product managers to define metrics for new lending features and present findings to senior stakeholders every quarter
Data Analyst, Juniper Retail February 2020 – March 2022
• Analysed sales data for 220 stores in SQL to identify underperforming product lines, supporting a range review that lifted margin by 4%
• Created weekly Tableau reports for the merchandising team and trained 15 colleagues to use them without analyst support
Junior Analyst, Alder Insurance May 2018 – January 2020
• Cleaned and validated claims data in Excel, checking roughly 3,000 records a week for missing or inconsistent values
• Prepared charts and commentary for the monthly operations review and answered ad hoc data requests from team leaders
EDUCATION
BSc Economics, 2017
CERTIFICATIONS
Tableau Desktop Specialist, 2021
SKILLS
SQL, Python, Power BI, Tableau, Excel, Statistics`,
  },
  {
    // A date column that the PDF text puts after all the roles.
    id: "side-column",
    dates: ["2021-01|Present", "2018-05|2020-12", "2016-02|2018-04"],
    text: `${HEAD("Priya Nair", "Registered Nurse")}EXPERIENCE
Charge Nurse, St Luke's Hospital
- Lead a 28 bed medical surgical unit and assign staff each shift
- Reduced patient falls by 22% through hourly rounding
Staff Nurse, Mercy General
- Provided patient care for up to 6 patients a shift
- Documented care in Epic EMR and educated families at discharge
Nurse Resident, Lakeside Clinic
- Completed a residency across cardiac and general wards
- Assisted with admissions and vital signs
Jan 2021 - Present
May 2018 - Dec 2020
Feb 2016 - Apr 2018
EDUCATION
Bachelor of Science in Nursing, State University, 2015
LICENCES
Registered Nurse, Texas Board of Nursing, 2016
SKILLS
Patient care, EMR, Triage, IV therapy, HIPAA`,
  },
  {
    // One employer, one overall date, separate dates for each title.
    id: "promotions",
    dates: ["2022-07|Present", "2020-01|2022-06", "2016-09|2019-12"],
    text: `${HEAD("Lee Tran", "Software Engineer")}WORK HISTORY
Vantage Software (Jan 2020 - Present)
Senior Software Engineer, Jul 2022 - Present
- Lead backend work on the billing platform in Node.js and PostgreSQL
- Reduced API latency by 45% by adding Redis caching
Software Engineer, Jan 2020 - Jun 2022
- Built React features for the customer portal used by 40,000 people
- Wrote integration tests and helped move deployments to Docker
Pinecrest Digital
Web Developer, Sep 2016 - Dec 2019
- Developed client websites in JavaScript and PHP
- Maintained 30 WordPress sites and fixed bugs
EDUCATION
BSc Computer Science, 2016
SKILLS
JavaScript, TypeScript, Node.js, React, PostgreSQL, Redis, Docker, AWS`,
  },
  {
    // Two jobs really did run over the same dates.
    id: "overlap",
    dates: ["2020-01|2023-12", "2020-01|2023-12", "2017-03|2019-11"],
    text: `${HEAD("Maya Cole", "Marketing Specialist")}EXPERIENCE
Marketing Specialist (part time), Fern & Co | 01/2020 - 12/2023
- Ran email campaigns to 18,000 subscribers in HubSpot
- Wrote two blog posts a week and handled SEO updates
Freelance Copywriter, Self employed | 01/2020 - 12/2023
- Wrote website copy for 25 small businesses
- Managed client briefs, revisions and invoicing
Marketing Assistant, Oakline Group | 03/2017 - 11/2019
- Assisted with events and social media posts
- Updated the company website and tracked results in Google Analytics
EDUCATION
BA Communications, 2016
SKILLS
SEO, Copywriting, HubSpot, Google Analytics, Email marketing, Social media`,
  },
  {
    id: "long",
    dates: Array.from({ length: 9 }, (_, i) => `${2024 - i * 2}-02|${i ? `${2026 - i * 2}-01` : "Present"}`),
    text: `${HEAD("Alex Morgan", "Project Manager")}EXPERIENCE\n${Array.from({ length: 9 }, (_, i) => `Project Manager, Contractor ${"ABCDEFGHI"[i]} Construction, Feb ${2024 - i * 2} to ${i ? `Jan ${2026 - i * 2}` : "Present"}
- Delivered ${i + 3} commercial building projects worth $${i + 2}M in total, coordinating designers, trades and client representatives from planning to handover
- Managed budgets, forecasting and monthly cost reports for the regional director and flagged overruns early
- Ran weekly site meetings with ${10 + i} subcontractors and kept the risk register up to date
- Responsible for safety inspections and permit paperwork with the city`).join("\n")}
EDUCATION
BEng Civil Engineering, 2007
SKILLS
Project management, Budgeting, Forecasting, Scheduling, Primavera, Risk management, Stakeholder management`,
  },
];

const JOBS = [
  {
    title: "Senior Data Analyst",
    company: "Finch Health",
    requirements: ["Strong SQL and Python", "Experience with Tableau or Power BI", "5+ years in analytics", "Stakeholder management"],
    responsibilities: ["Build dashboards for clinical and finance teams", "Automate recurring reporting", "Present insights to leadership"],
    qualifications: ["Degree in statistics, data science or similar"],
    keywords: ["SQL", "Python", "Tableau", "Power BI", "dashboards", "reporting", "statistics"],
  },
  {
    title: "Operations Manager",
    company: "Harbor Foods",
    requirements: ["People management", "Budgeting and forecasting", "Continuous improvement or Lean", "3+ years managing a team"],
    responsibilities: ["Run daily site operations", "Improve process efficiency", "Own scheduling, safety and performance reporting"],
    qualifications: ["Bachelor's degree preferred"],
    keywords: ["operations", "budgeting", "forecasting", "lean", "scheduling", "safety", "process improvement"],
  },
  {
    title: "Backend Engineer",
    company: "Tidewater",
    requirements: ["Node.js or Go in production", "PostgreSQL", "AWS and Docker", "4+ years of software engineering"],
    responsibilities: ["Design and run APIs", "Improve reliability and latency", "Review code and mentor engineers"],
    qualifications: ["Computer science degree or equivalent experience"],
    keywords: ["Node.js", "Go", "PostgreSQL", "AWS", "Docker", "API", "Redis", "CI/CD"],
  },
];

const { POST: upload } = await import(pathToFileURL(`${ROOT}/app/api/resume/upload/route.js`).href);
const { POST: tailor } = await import(pathToFileURL(`${ROOT}/app/api/tailor/route.js`).href);
// Always today's date reader, so both versions are judged alike.
const { parseCvDate } = await import(pathToFileURL(resolvePath("lib/ats/rules.js")).href);
const { extractSkills } = await import(pathToFileURL(resolvePath("lib/resume-job-match.js")).href);
const { unsupportedTerms } = await import(pathToFileURL(resolvePath("lib/cv-facts.js")).href);
const { hasTerm, isBarelyChanged } = await import(pathToFileURL(resolvePath("lib/bullet-diff.js")).href);
const { claimedSkillChecker } = await import(pathToFileURL(resolvePath("lib/skill-guard.js")).href);

const post = async (handler, body) => {
  const res = await handler(new Request("http://test", { method: "POST", body: JSON.stringify(body) }));
  return { status: res.status, ...(await res.json()) };
};
const month = (d) => {
  const p = parseCvDate(d);
  return !p ? `?${d ?? ""}` : p.present ? "Present" : `${Math.floor(p.lo / 12)}-${String((p.lo % 12) + 1).padStart(2, "0")}`;
};
const dates = (cv) => (cv.work ?? []).map((w) => `${month(w.startDate)}|${month(w.endDate)}`);
const lines = (w) => String(w?.description ?? "").split("\n").filter((l) => l.trim());
const words = (s) => new Set(s.toLowerCase().match(/[\p{L}\p{N}+#]{3,}/gu) ?? []);
const similarity = (a, b) => {
  const x = words(a), y = words(b);
  const shared = [...x].filter((w) => y.has(w)).length;
  return shared / (x.size + y.size - shared || 1);
};
const numbers = (s) => String(s).match(/\d[\d,.]*/g)?.map((n) => n.replace(/[,.]+$/, "").replace(/,/g, "")) ?? [];

async function inTurn(items, run, print) {
  const out = [];
  for (const item of items) {
    const result = await run(item).catch((e) => ({ error: e.message }));
    out.push(result);
    print(result);
    await new Promise((done) => setTimeout(done, PAUSE_MS));
  }
  return out;
}

// --only=long,side-column runs just those, --cvs=2 the first two.
const only = arg("only")?.split(",");
const cvs = CVS.filter((cv) => !only || only.includes(cv.id)).slice(0, Number(arg("cvs", CVS.length)));

const uploads = await inTurn(cvs, async (cv) => {
  const started = Date.now();
  const res = await post(upload, { text: cv.text });
  if (!res.data) return { id: cv.id, error: `${res.status} ${res.error}` };
  const got = dates(res.data);
  return { id: cv.id, seconds: Math.round((Date.now() - started) / 1000), datesOk: got.join() === cv.dates.join(), got, want: cv.dates, cv: res.data };
}, (u) => console.log("UPLOAD", u.id, u.error ?? `${u.datesOk ? "dates ok" : `DATES WRONG got ${u.got} want ${u.want}`} ${u.seconds}s`));

// One CV meets every job, to show the score follows the job. The rest get one each.
const runs = uploads.flatMap((u, i) =>
  (!u.cv ? [] : FULL || i === 1 ? JOBS : [JOBS[(i + 1) % JOBS.length]]).map((job) => ({ u, job })));
const tailored = await inTurn(runs, async ({ u, job }) => {
  const started = Date.now();
  const res = await post(tailor, { referenceCV: u.cv, jobData: job });
  const base = { cv: u.id, job: job.title, seconds: Math.round((Date.now() - started) / 1000) };
  if (!res.data) return { ...base, error: `${res.status} ${res.error}` };
  const out = res.data.tailoredCV;
  const moved = out.work.flatMap((w, i) =>
    lines(w).map((l) => Math.max(0, ...lines(u.cv.work[i]).map((o) => similarity(o, l)))));
  const invented = out.work.flatMap((w, i) => {
    const known = new Set(numbers(Object.values(u.cv.work[i] ?? {}).join(" ")));
    return numbers(w.description).filter((n) => !known.has(n));
  });
  const claimed = claimedSkillChecker(u.cv);
  const wording = `${out.basics.summary}\n${out.work.map((w) => w.description).join("\n")}`;
  const added = [...extractSkills(wording).filter((s) => !claimed(s)), ...unsupportedTerms(u.cv, job).filter((term) => hasTerm(wording, term))];
  return {
    ...base,
    datesKept: dates(out).join() === dates(u.cv).join(),
    roles: `${out.work.length}/${u.cv.work.length}`,
    bullets: moved.length,
    similarity: +(moved.reduce((a, b) => a + b, 0) / (moved.length || 1)).toFixed(2),
    barelyChanged: out.work.flatMap((w, i) => lines(w).filter((l) => isBarelyChanged(l, lines(u.cv.work[i])))).length,
    invented,
    addedSkills: added,
    label: out.basics.label,
    summary: out.basics.summary,
    letter: res.data.coverLetter,
    score: res.data.atsScore.score,
    parts: res.data.atsScore.parts?.map((p) => `${p.key} ${p.score}`).join(", "),
    work: out.work,
  };
}, (t) => console.log("TAILOR", t.cv, "|", t.job, "|", t.error ?? `dates ${t.datesKept ? "kept" : "CHANGED"} roles ${t.roles} similarity ${t.similarity} barely changed ${t.barelyChanged}/${t.bullets} invented [${[...t.invented, ...t.addedSkills]}] score ${t.score} ${t.seconds}s (${t.parts})`));

if (arg("out")) writeFileSync(arg("out"), JSON.stringify({ uploads, tailored }, null, 1));
