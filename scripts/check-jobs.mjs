// npm run check:jobs
import { CATEGORIES, EMPLOYMENT_TYPES, FeedBusyError, boardKey, boardUrl, boardsFromUrls, categorise, closedUrls, countryFrom, crawlBoard, crawlJobs, dedupeAcrossSources, knownBoards, logoFromImage, logoFromImages, normaliseEmploymentType, parseAtsResult, parseAtsUrl, parseBoardUrl, parseEnrichResponse, publicJob, readJsonCapped, rowsFromFeed, stripCompanyFromTitle } from "../lib/job-crawler.js";

const assert = (c, m) => {
  if (!c) {
    console.error("FAIL:", m);
    process.exit(1);
  }
};

// --- URL parsing, one case per ATS ---
const gh = parseAtsUrl("https://boards.greenhouse.io/acme-corp/jobs/4512?gh_src=abc");
assert(gh?.company === "Acme Corp", `greenhouse company, got ${gh?.company}`);
assert(gh?.source === "greenhouse", "greenhouse source");
assert(gh?.url === "https://boards.greenhouse.io/acme-corp/jobs/4512", "tracking params dropped");

assert(parseAtsUrl("https://job-boards.greenhouse.io/acme/jobs/9")?.company === "Acme", "greenhouse job-boards host");
assert(parseAtsUrl("https://jobs.lever.co/ramp/1a2b-3c")?.source === "lever", "lever source");
assert(parseAtsUrl("https://jobs.ashbyhq.com/linear/abc-def")?.company === "Linear", "ashby company");
assert(parseAtsUrl("https://apply.workable.com/tally/j/ABC123")?.company === "Tally", "workable company");
assert(parseAtsUrl("https://jobs.smartrecruiters.com/PostHog/7431")?.company === "PostHog", "existing casing preserved");
// careers.smartrecruiters.com 302s to jobs.*, so it never carries a posting.
assert(
  parseAtsUrl("https://careers.smartrecruiters.com/PostHog/7431") === null,
  "the redirecting smartrecruiters host is not a posting host"
);

// Workday reads the employer off the subdomain, not the path.
const wd = parseAtsUrl("https://acme.wd1.myworkdayjobs.com/en-US/careers/job/Remote/Engineer_R-1");
assert(wd?.company === "Acme", `workday company, got ${wd?.company}`);
assert(wd?.source === "workday", "workday source");
assert(
  parseAtsUrl("https://acme.wd1.myworkdayjobs.com/en-US/careers") === null,
  "workday search page is not a posting"
);

// --- non-jobs are skipped, never guessed at ---
assert(parseAtsUrl("https://www.linkedin.com/jobs/view/123") === null, "aggregator rejected");
assert(parseAtsUrl("https://boards.greenhouse.io/acme") === null, "board index is not a posting");
assert(parseAtsUrl("not a url") === null, "garbage rejected");

// --- the same job on two hosts collapses to one row, ATS wins ---
const dupes = dedupeAcrossSources([
  { url: "https://cohere.com/careers/staff-engineer", title: "Staff Engineer", company: "Cohere", companySlug: "cohere", source: "company" },
  { url: "https://jobs.ashbyhq.com/cohere/abc", title: "Staff Engineer at Cohere", company: "Cohere", companySlug: "cohere", source: "ashby" },
]);
assert(dupes.length === 1, `cross-source duplicate collapsed, got ${dupes.length}`);
assert(dupes[0].source === "ashby", "the ATS row is the one kept");
assert(
  dedupeAcrossSources([
    { url: "a", title: "Staff Engineer", company: "Cohere", companySlug: "cohere", source: "ashby" },
    { url: "b", title: "Staff Designer", company: "Cohere", companySlug: "cohere", source: "ashby" },
  ]).length === 2,
  "different roles at one company are not merged"
);

// --- title stripping (the paywall's teeth) ---
assert(stripCompanyFromTitle("Senior Engineer - Acme", "Acme", "acme") === "Senior Engineer", "trailing dash form");
assert(stripCompanyFromTitle("Acme: Senior Engineer", "Acme", "acme") === "Senior Engineer", "leading colon form");
assert(stripCompanyFromTitle("Senior Engineer at Acme Corp", "Acme Corp", "acme-corp") === "Senior Engineer", "'at' form");
assert(
  stripCompanyFromTitle("Job Application for Data Engineer at Acme Corp", "Acme Corp", "acme-corp") === "Data Engineer",
  "greenhouse 'Job Application for' form"
);
assert(stripCompanyFromTitle("Backend Engineer", "Acme", "acme") === "Backend Engineer", "clean title untouched");
// slug spelling differs from the rendered company name
assert(stripCompanyFromTitle("AcmeCorp - Designer", "Acme Corp", "acme-corp") === "Designer", "slug variant matched");

// --- junk titles are dropped, not stored ---
const mk = (title) => ({ url: "https://jobs.lever.co/acme/1", title });
assert(parseAtsResult(mk("page_title")) === null, "placeholder title rejected");
assert(parseAtsResult(mk("Careers")) === null, "nav title rejected");
assert(parseAtsResult(mk("Careers at BoxCast")) === null, "title that strips down to junk rejected");
assert(parseAtsResult(mk("Product Designer @ Railway"))?.title === "Product Designer @ Railway", "real title kept raw for premium");
assert(parseAtsResult(mk("  ")) === null, "blank title rejected");
assert(parseAtsResult(mk("---")) === null, "letterless title rejected");
assert(parseAtsResult(mk("Staff Engineer"))?.title === "Staff Engineer", "real title kept");
assert(parseAtsResult(mk("Staff Engineer"))?.category === "Engineering", "category set at parse time");
assert(parseAtsResult(mk("Staff Engineer")).postedAt === null, "absent publishedDate stays null");

// --- stale postings are dropped, unknown dates pass ---
const dated = (daysAgo) => ({
  url: "https://jobs.lever.co/acme/1",
  title: "Staff Engineer",
  publishedDate: new Date(Date.now() - daysAgo * 864e5).toISOString(),
});
assert(parseAtsResult(dated(5)) !== null, "recent posting kept");
assert(parseAtsResult(dated(429)) === null, "429-day-old posting dropped");
assert(parseAtsResult(dated(61)) === null, "just past the cutoff is dropped");
assert(parseAtsResult({ ...dated(5), publishedDate: "garbage" })?.postedAt === null, "unparseable date treated as unknown");

// --- job feeds: one sample per source ---
const daysAgo = (n) => new Date(Date.now() - n * 864e5).toISOString();
const ghJob = {
  id: 42,
  title: "Staff Engineer",
  // The feed links to the employer's own site, which has no slug to read.
  absolute_url: "https://acme.com/jobs/search?gh_jid=42",
  location: { name: "Remote, Netherlands" },
  first_published: daysAgo(3),
  content: "&lt;p&gt;Build &amp;amp; ship.&lt;/p&gt;&lt;p&gt;Go&lt;/p&gt;",
};
const ghBoard = { source: "greenhouse", companySlug: "acme" };
const ghRows = (...jobs) => rowsFromFeed(ghBoard, { jobs });
const [ghRow] = ghRows(ghJob);
assert(ghRow?.url === "https://job-boards.greenhouse.io/acme/jobs/42", `greenhouse URL from slug and id, got ${ghRow?.url}`);
assert(ghRow.snippet === "Build & ship. Go", `encoded HTML becomes text, got ${ghRow.snippet}`);
assert(ghRow.location === "Remote, Netherlands" && ghRow.remote === true, "greenhouse location and remote");
assert(ghRow.description === "Build & ship.\nGo", `full text kept with its lines, got ${ghRow.description}`);
assert(ghRow.country === "nl", "country read from the location line");
assert(ghRows({ ...ghJob, location: { name: "Berlin" } })[0]?.remote === false, "on-site posting kept and not called remote");
assert(ghRows({ ...ghJob, location: { name: "Hybrid / Remote, Berlin" } })[0]?.remote === false, "hybrid is not remote");
assert(ghRows({ ...ghJob, title: "Account Executive" })[0]?.category === "Sales", "every kind of role is kept");
assert(ghRows({ ...ghJob, first_published: daysAgo(61) }).length === 0, "stale feed posting dropped");
const many = ghRows(
  ...Array.from({ length: 80 }, (_, i) => ({
    ...ghJob,
    id: i + 1,
    first_published: daysAgo(41 - (i + 1) / 2),
    location: { name: i < 30 ? "Remote" : "Berlin" },
  }))
);
assert(many.length === 50, "50 per company at most");
assert(many.filter((j) => j.remote).length === 25, "up to 25 remote roles go first, even when older");
assert(many.some((j) => j.url.endsWith("/80")) && !many.some((j) => j.url.endsWith("/31")), "then the newest of the rest");

const [leverRow] = rowsFromFeed({ source: "lever", companySlug: "acme" }, [
  {
    id: "1a2b",
    text: "Product Designer",
    workplaceType: "remote",
    categories: { location: "London", commitment: "Full-time" },
    createdAt: Date.now() - 864e5,
    descriptionPlain: "Design\nthings",
  },
]);
assert(leverRow?.url === "https://jobs.lever.co/acme/1a2b", "lever URL");
assert(leverRow.employmentType === "Full time" && leverRow.postedAt instanceof Date, "lever type and date");

const ashbyJob = {
  id: "c3d4",
  title: "Data Engineer",
  workplaceType: "Remote",
  isRemote: true,
  isListed: true,
  location: "Europe",
  employmentType: "FullTime",
  publishedAt: daysAgo(2),
  compensation: { scrapeableCompensationSalarySummary: "€90K - €120K" },
  descriptionPlain: "Pipelines",
};
const ashbyRows = (job) => rowsFromFeed({ source: "ashby", companySlug: "acme" }, { jobs: [job] });
assert(ashbyRows(ashbyJob)[0]?.url === "https://jobs.ashbyhq.com/acme/c3d4", "ashby URL");
assert(ashbyRows(ashbyJob)[0].salary === "€90K - €120K", "ashby salary");
assert(ashbyRows({ ...ashbyJob, workplaceType: "Hybrid" })[0]?.remote === false, "hybrid flagged as remote is not remote");
assert(ashbyRows({ ...ashbyJob, isListed: false }).length === 0, "unlisted posting dropped");
assert(rowsFromFeed(ghBoard, {}).length === 0, "empty feed yields no rows");

const [workableRow] = rowsFromFeed({ source: "workable", companySlug: "acme-1" }, {
  name: "Acme",
  jobs: [
    {
      shortcode: "AB12",
      title: "Nurse",
      telecommuting: false,
      employment_type: "Part-time",
      city: "Athens",
      country: "Greece",
      locations: [{ countryCode: "GR" }],
      published_on: daysAgo(1),
      description: "<p>Care</p><ul><li>Kind</li></ul>",
    },
  ],
});
assert(workableRow?.url === "https://apply.workable.com/acme-1/j/AB12" && workableRow.company === "Acme", "workable URL and name");
assert(workableRow.country === "gr" && workableRow.category === "Healthcare", "workable country and category");
assert(workableRow.description === "Care\nKind", `workable text, got ${workableRow.description}`);

const offer = {
  slug: "dev-1",
  title: "Developer",
  status: "published",
  remote: true,
  country_code: "NL",
  employment_type_code: "fulltime_permanent",
  published_at: "2026-12-15 10:26:39 UTC",
  salary: { min: "50000", max: "60000", currency: "EUR", period: "year" },
  description: "<p>Do</p>",
  requirements: "<p>Know</p>",
};
const [offerRow] = rowsFromFeed({ source: "recruitee", companySlug: "acme" }, { offers: [offer] }, Date.parse("2026-12-30"));
assert(offerRow?.url === "https://acme.recruitee.com/o/dev-1" && offerRow.employmentType === "Full time", "recruitee URL and type");
assert(offerRow.salary === "EUR 50,000 - 60,000 per year", `recruitee salary, got ${offerRow.salary}`);
assert(offerRow.postedAt?.toISOString() === "2026-12-15T10:26:39.000Z", "recruitee date");

const rip = (id, label) => ({ uuid: id, name: "Engineer", workLocation: { label } });
const ripRows = rowsFromFeed({ source: "rippling", companySlug: "acme" }, [rip("u1", "Remote (United States)"), rip("u1", "Austin, TX"), rip("u2", "Austin, TX")]);
assert(ripRows.length === 2 && ripRows[0].remote && ripRows[1].country === "us", "a rippling posting listed per location is one row");

const wdBoard = parseBoardUrl("https://acme.wd1.myworkdayjobs.com/en-US/Careers/job/Oslo/Dev_R1");
assert(wdBoard?.site === "Careers" && wdBoard.host === "acme.wd1.myworkdayjobs.com", "workday career site read past the language");
const [wdRow] = rowsFromFeed(wdBoard, { jobs: [{ title: "Dev", externalPath: "/job/Oslo/Dev_R1", locationsText: "Oslo", postedOn: "Posted 3 Days Ago" }] });
assert(wdRow?.url === "https://acme.wd1.myworkdayjobs.com/Careers/job/Oslo/Dev_R1", `workday URL, got ${wdRow?.url}`);
assert(Math.round((Date.now() - wdRow.postedAt) / 864e5) === 3, "workday relative date");

assert(countryFrom("GB") === "gb" && countryFrom("United States") === "us" && countryFrom(null, "Austin, TX") === "us", "countries");
assert(countryFrom(null, "Join us in Berlin, in person") === null, "lowercase words are not state or country codes");

// --- closed jobs: gone from a full listing means gone, nothing else does ---
const old = ["https://boards.greenhouse.io/acme/jobs/42", "https://job-boards.greenhouse.io/acme/jobs/7"];
assert(closedUrls(ghBoard, { jobs: [ghJob] }, old).join() === old[1], "only the unlisted posting closed, whatever its host");
assert(closedUrls(ghBoard, { error: "x" }, old).length === 0, "a malformed listing closes nothing");
assert(closedUrls(wdBoard, { jobs: [] }, old).length === 0, "a partial listing closes nothing");

const listedCount = knownBoards().length;
assert(listedCount > 100, `the content lists provide boards, got ${listedCount}`);
assert(
  knownBoards([{ source: "lever", companySlug: "zzz" }, { source: "lever", companySlug: "ZZZ" }, { source: "workday", companySlug: "zzz" }]).length === listedCount + 1,
  "pool boards added once, and a workday employer without its career site is no board"
);
assert(boardKey(wdBoard) === "workday:acme:careers", "workday key holds the career site");
assert(
  boardsFromUrls(["https://acme.recruitee.com/o/x", "https://example.com/jobs/1", "https://acme.wd1.myworkdayjobs.com/en-US/job/Dev_1", null]).length === 1,
  "boards are only read off hiring platforms we can crawl"
);

// --- oversized feeds are abandoned, not parsed ---
assert((await readJsonCapped(new Response('{"jobs":["é"]}')))?.jobs[0] === "é", "small feed parsed");
assert((await readJsonCapped(new Response('{"jobs":[1,2,3]}'), 5)) === null, "feed over the cap is dropped");

// --- known rows are refreshed but cost no logo fetch (and no model call) ---
const realFetch = globalThis.fetch;
delete process.env.GROQ_API_KEY;
let pageFetches = 0;
globalThis.fetch = async (url) => {
  if (String(url).includes("/boards/zz-test/jobs")) return new Response(JSON.stringify({ jobs: [ghJob] }));
  if (!/boards-api\.greenhouse|api\.lever|api\.ashbyhq/.test(url)) pageFetches++;
  return new Response("", { status: 404 });
};
const zz = { source: "greenhouse", companySlug: "zz-test" };
const budget = () => ({ details: 5, enrich: 5 });
const fresh = await crawlBoard(zz, { budget: budget() });
assert(fresh.rows.length === 1 && pageFetches > 0 && !("_text" in fresh.rows[0]), "a new row gets a logo lookup");
pageFetches = 0;
const again = await crawlBoard(zz, { budget: budget(), findKnown: async (urls) => urls });
assert(again.rows.length === 1 && again.known === 1 && pageFetches === 0, "a known row is kept without one");

// An empty answer must repeat before it takes jobs down.
globalThis.fetch = async () => new Response(JSON.stringify({ jobs: [] }));
assert((await crawlBoard(zz, { budget: budget(), stored: old })).closed.length === 0, "first empty listing closes nothing");
assert((await crawlBoard(zz, { budget: budget(), stored: old, emptyBefore: true })).closed.length === 2, "second one does");

// Workday: details fetched for new rows, removed ones confirmed one by one.
const wdStored = ["Gone_R2", "Open_R3", "Odd_R4"].map((n) => `https://acme.wd1.myworkdayjobs.com/Careers/job/Oslo/${n}`);
globalThis.fetch = async (url) => {
  if (url.endsWith("/jobs")) return Response.json({ jobPostings: [{ title: "Dev", externalPath: "/job/Oslo/Dev_R1", locationsText: "2 Locations" }] });
  if (url.endsWith("Dev_R1")) return Response.json({ jobPostingInfo: { jobDescription: "<p>Ship</p>", location: "Oslo", remoteType: "Hybrid Remote", timeType: "Full time", startDate: "2026-12-01" } });
  if (url.endsWith("Gone_R2")) return Response.json({ errorCode: "S22" }, { status: 403 });
  if (url.endsWith("Odd_R4")) return Response.json({}, { status: 403 });
  return Response.json({});
};
const wdRun = await crawlBoard(wdBoard, { budget: budget(), stored: wdStored });
assert(wdRun.rows[0]?.description === "Ship" && wdRun.rows[0].location === "Oslo" && !wdRun.rows[0].remote, "workday detail fills the row");
assert(wdRun.closed.join() === wdStored[0], `only the removed workday posting closed, got ${wdRun.closed}`);
const spent = await crawlBoard(wdBoard, { budget: { details: 0, enrich: 0 } });
assert(spent.rows.length === 0, "a new posting without its text waits for the next visit");

// A rate limited board is put off, and the run carries on.
globalThis.fetch = async (url) => (url.includes("busy") ? new Response("", { status: 429 }) : Response.json({ jobs: [ghJob] }));
const queue = [{ source: "ashby", companySlug: "busy" }, zz];
const saved = [];
const failed = [];
const run = await crawlJobs({
  claim: async () => queue.shift() ?? null,
  save: async (board) => saved.push(board.companySlug),
  fail: async (board, error) => failed.push(error instanceof FeedBusyError),
});
assert(run.busy === 1 && failed[0] === true && saved.join() === "zz-test" && run.errors.length === 0, "429 is not an error");
globalThis.fetch = realFetch;

// --- logo allowlist ---
assert(
  logoFromImage("https://lever-client-logos.s3.us-west-2.amazonaws.com/abc.png") !== null,
  "lever client logo accepted"
);
assert(
  logoFromImage("https://s3-recruiting.cdn.greenhouse.io/external_greenhouse_job_boards/logos/1/x.png") !== null,
  "greenhouse logo accepted"
);
assert(
  logoFromImage("https://app.ashbyhq.com/api/images/org-theme-logo/a/b/c.png") !== null,
  "ashby org-theme-logo accepted"
);
assert(
  logoFromImage("https://app.ashbyhq.com/api/images/org-theme-social/a/b/c.png") === null,
  "ashby social banner rejected"
);
assert(
  logoFromImage("https://app.ashbyhq.com/api/images/org-theme-wordmark/a/b/c.png") === null,
  "ashby wordmark rejected as illegible at tile size"
);
assert(
  logoFromImage("https://jobs.lever.co/img/lever-logo-refresh.svg") === null,
  "the ATS's own logo must never brand an employer's job"
);
assert(
  logoFromImage("https://s4-recruiting.cdn.greenhouse.io/job_board_renderer/job_board_configurations/x.png") === null,
  "greenhouse board config graphic rejected"
);
assert(logoFromImage("http://lever-client-logos.s3.amazonaws.com/a.png") === null, "non https rejected");
assert(logoFromImage("evil") === null, "garbage rejected");
assert(logoFromImage(null) === null, "null rejected");
assert(
  publicJob({ _id: "x", title: "Engineer", company: "Acme", companySlug: "acme", url: "u", logo: "https://x/y.png" }, false).logo === null,
  "free tier gets no logo"
);
assert(
  logoFromImages([
    "https://jobs.lever.co/img/lever-logo-refresh.svg",
    "https://lever-client-logos.s3.us-west-2.amazonaws.com/abc.png",
  ]) === "https://lever-client-logos.s3.us-west-2.amazonaws.com/abc.png",
  "first allowlisted URL wins"
);
assert(boardUrl("ashby", "railway") === "https://jobs.ashbyhq.com/railway", "ashby board URL");
assert(boardUrl("greenhouse", "grafanalabs") === "https://job-boards.greenhouse.io/grafanalabs", "greenhouse board URL");
assert(boardUrl("smartrecruiters", "PostHog") === "https://jobs.smartrecruiters.com/PostHog", "smartrecruiters board URL");
assert(boardUrl("workday", "acme") === null, "no derivable workday board index");
assert(boardUrl("company", "cohere") === null, "a company posting is already the company's page");

// --- category derivation ---
assert(categorise("Senior Backend Engineer") === "Engineering", "engineer -> Engineering");
assert(categorise("Product Designer") === "Design", "Product Designer is Design, not Product");
assert(categorise("Data Engineer") === "Data & AI", "Data Engineer is Data, not Engineering");
assert(categorise("Machine Learning Engineer") === "Data & AI", "ML Engineer is Data");
assert(categorise("Senior Product Manager") === "Product", "PM -> Product");
assert(categorise("Staff UX Researcher") === "Design", "UX -> Design");
assert(categorise("Functional Registered Dietitian") === "Healthcare", "dietitian -> Healthcare");
assert(categorise("Chief of Staff") === "Other", "unmatched -> Other");
assert(categorise("Customer Success Manager") === "Customer support", "success -> Customer support");
assert(categorise("Payroll Specialist") === "Finance" && categorise("Technical Recruiter") === "People & HR", "finance and people roles");
assert(categorise("Security Operations Engineer") === "Engineering", "an engineer stays in Engineering");
// Roles that merely mention AI or data are engineering, not Data & AI.
assert(
  categorise("Senior Frontend Engineer (Next.js & React, AI-Native)") === "Engineering",
  "AI-Native frontend role is Engineering"
);
assert(
  categorise("Staff Software Engineer, AI & Platform") === "Engineering",
  "AI & Platform is Engineering"
);
assert(
  categorise("Senior Backend Engineer - Databases") === "Engineering",
  '"Databases" must not match the data rule'
);
assert(categorise("Data Scientist") === "Data & AI", "Data Scientist is Data & AI");
assert(categorise("Analytics Engineer") === "Data & AI", "Analytics Engineer is Data & AI");
assert(categorise("Tier 2 Product Owner") === "Product", "Product Owner is Product");
assert(CATEGORIES.includes(categorise("anything")), "always returns a known category");

// --- employment type normalisation (the model will not stick to the enum) ---
for (const v of ["Full time", "Full Time", "Full-time", "FullTime", "full time", "Full-Time (Remote)"]) {
  assert(normaliseEmploymentType(v) === "Full time", `"${v}" should normalise to Full time`);
}
assert(normaliseEmploymentType("part-time") === "Part time", "part-time normalised");
assert(normaliseEmploymentType("Freelance") === "Contract", "freelance is Contract");
assert(normaliseEmploymentType("Internship") === "Internship", "internship kept");
assert(normaliseEmploymentType(null) === null, "null stays null");
assert(normaliseEmploymentType("SALARIED_FT") === "Full time" && normaliseEmploymentType("fulltime_permanent") === "Full time", "rippling and recruitee types");
assert(normaliseEmploymentType("Permanent Staff") === null, "unrecognised value is dropped, not guessed");
assert(
  EMPLOYMENT_TYPES.includes(normaliseEmploymentType("Full Time")),
  "output is always one of the known types"
);

// --- enrichment response parsing (a bad batch must cost nothing) ---
assert(parseEnrichResponse("not json").size === 0, "garbage reply yields no fields");
assert(parseEnrichResponse('{"jobs":null}').size === 0, "missing array yields no fields");
const pe = parseEnrichResponse(JSON.stringify({
  jobs: [
    { i: 0, location: "Remote - US", salary: "$190,000-$220,000 per year", employmentType: "Full time", postedAt: "2026-08-17" },
    { i: 1, location: "null", salary: "  ", employmentType: null, postedAt: "not-a-date" },
    { i: 2, location: "London, UK", postedAt: "2099-01-01" },
  ],
}));
assert(pe.get(0).location === "Remote - US", "location parsed");
assert(pe.get(0).salary === "$190,000-$220,000 per year", "salary parsed");
assert(pe.get(0).postedAt instanceof Date, "valid date parsed");
assert(pe.get(1).location === null, 'the string "null" is treated as absent');
assert(pe.get(1).salary === null, "whitespace-only is treated as absent");
assert(pe.get(1).postedAt === null, "unparseable date rejected");
assert(pe.get(2).postedAt === null, "future date rejected as a hallucination");

// --- backstop: title spells the company differently than the slug ---
const freeTitle = (title, company, slug) =>
  publicJob({ _id: "x", title, company, companySlug: slug, url: "u" }, false).title;
assert(
  freeTitle("Graphic Designer (Remote) at Intelligent Technical Solutions", "Its", "its") ===
    "Graphic Designer (Remote)",
  "abbreviated slug: full name still removed"
);
assert(
  freeTitle("Instructional Designer at Fresh Prints", "Freshprints", "freshprints") ===
    "Instructional Designer",
  "concatenated slug vs spaced title"
);
assert(
  freeTitle("Product Designer @ Sunrise Robotics Corporation", "Sunrise", "sunrise") ===
    "Product Designer",
  "slug is only the first word of the company"
);
assert(
  freeTitle("Senior Engineer - Backend", "Acme", "acme") === "Senior Engineer - Backend",
  "a dash separating a role qualifier is NOT treated as a company marker"
);
assert(freeTitle("Growth Lead, hireEZ", "hireEZ", "hiretual-3") === "Growth Lead", "a slug unlike the name still hides the name");
// The company pass derives slugs from domains, which are concatenated.
assert(
  freeTitle("Staff Software Engineer - Capital One", "Capitalone", "capitalone") ===
    "Staff Software Engineer",
  "concatenated domain slug matches the spaced company in the title"
);
assert(
  freeTitle("Lead Software Engineer (Remote) | UnitedHealth Group", "Unitedhealthgroup", "unitedhealthgroup") ===
    "Lead Software Engineer (Remote)",
  "long concatenated slug matches a spaced title"
);
assert(
  freeTitle("Senior Engineer", "Acme", "acme") === "Senior Engineer",
  "a short slug is left to exact matching, no letter-by-letter fishing"
);

// --- the gate: nothing paid may survive into a free response ---
const job = {
  _id: "abc123",
  url: "https://boards.greenhouse.io/acme-corp/jobs/4512",
  title: "Senior Engineer at Acme Corp",
  company: "Acme Corp",
  companySlug: "acme-corp",
  // names the company on purpose. the fixture has to exercise the leak path
  snippet: "Acme Corp is hiring engineers. Email careers@acme-corp.com",
  remote: true,
  postedAt: new Date(),
};

const free = publicJob(job, false);
assert(free.company === null, "free: company withheld");
assert(free.applyUrl === null, "free: apply URL withheld");
assert(free.locked === true, "free: locked flag set");
assert(!("url" in free), "free: raw url never serialized");
assert(free.snippet === null, "free: snippet withheld (it names the employer)");
assert(
  !JSON.stringify(free).toLowerCase().includes("acme"),
  `free: company leaked somewhere in the payload. ${JSON.stringify(free)}`
);

const pro = publicJob(job, true);
assert(pro.company === "Acme Corp", "pro: company present");
assert(pro.applyUrl === job.url, "pro: apply URL present");
assert(pro.locked === false, "pro: unlocked");
assert(pro.snippet === job.snippet, "pro: snippet present");

// trailing punctuation on a legal name must not survive the strip
assert(
  stripCompanyFromTitle("Glass Health Inc. - Founding Engineer", "Glass Health Inc", "glass-health-inc") ===
    "Founding Engineer",
  "legal-suffix period handled"
);

// a null session must fall through to the locked branch, not the paid one
assert(publicJob(job, undefined).locked === true, "undefined isPremium defaults to locked");

console.log("job-crawler self-check OK");
