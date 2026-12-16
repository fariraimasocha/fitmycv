// npm run check:treg
// Fixtures only: this never calls treg, with or without a token.
import {
  matchTregJob,
  normalizeJobRow,
  rankTregJobs,
  searchJobsForCV,
  toDigestRow,
  tregCall,
  tregEnabled,
} from "../lib/treg.js";

const assert = (c, m) => {
  if (!c) {
    console.error("FAIL:", m);
    process.exit(1);
  }
};

// --- normalization, one fixture per provider shape we have seen ---
const theirstack = normalizeJobRow({
  job_title: "Senior Data Engineer",
  company_name: "Acme",
  url: "https://acme.example/jobs/1?utm_source=treg",
  location: "Berlin, Germany",
  date_posted: "2026-12-01T00:00:00Z",
  employment_type: "Full-time",
  salary: { min: 90000, max: 120000, currency: "EUR", period: "year" },
  description: "We use Python and SQL on a streaming platform.",
});
assert(theirstack?.title === "Senior Data Engineer", "theirstack title");
assert(theirstack?.company === "Acme", "theirstack company");
assert(theirstack?.companySlug === "acme", "company slug");
assert(theirstack?.salary.includes("90,000"), "salary object formatted");
assert(theirstack?.postedAt instanceof Date, "posted date parsed");
assert(theirstack?.employmentType === "Full-time", "employment type kept");
assert(theirstack?.snippet.length > 0, "snippet from description");

const hirebase = normalizeJobRow({
  title: "Frontend Engineer",
  hiring_company: { name: "Northwind" },
  apply_url: "https://northwind.example/careers/fe",
  location: { city: "Austin", state: "Texas", country: "US" },
  salary_min: 120000,
  salary_max: 150000,
  salary_currency: "USD",
  is_remote: true,
});
assert(hirebase?.company === "Northwind", "nested company name");
assert(hirebase?.location === "Austin, Texas, US", "object location joined");
assert(hirebase?.salary.includes("120,000"), "split salary fields joined");
assert(hirebase?.remote === true, "boolean remote flag");

// The real hirebase row, field for field.
const hirebaseReal = normalizeJobRow({
  _id: "6b1adabbe067e568a84e4cbc",
  job_title: "Software Engineer (Python/React)",
  description: "<h2>Requirements</h2><ul><li>3 years of Python</li></ul>",
  application_link: "https://www.linkedin.com/jobs/view/4499708176",
  location_raw: "Paris, Île-de-France, France",
  location_type: "Hybrid",
  date_posted: "2026-12-07",
  company_name: "Manty",
  company_slug: "manty",
  salary_range: { min: 42000, max: null, currency: "EUR", period: "yearly" },
});
assert(hirebaseReal?.title === "Software Engineer (Python/React)", "hirebase job_title");
assert(hirebaseReal?.url === "https://www.linkedin.com/jobs/view/4499708176", "hirebase application_link");
assert(hirebaseReal?.companySlug === "manty", "provider company_slug wins");
assert(hirebaseReal?.location === "Paris, Île-de-France, France", "hirebase location_raw");
assert(hirebaseReal?.remote === false, "hybrid is not remote");
assert(!/[<>]/.test(hirebaseReal?.snippet ?? ""), "HTML stripped from the snippet");
assert(hirebaseReal?.salary.includes("42,000"), "salary_range object read");

const jobspipe = normalizeJobRow({
  title: "Product Designer",
  employer: "Linear",
  job_url: "https://jobs.lever.co/linear/abc",
  place: "Remote",
  work_type: "Remote",
  posted_at: "2026-11-20",
});
assert(jobspipe?.company === "Linear", "employer fallback");
assert(jobspipe?.remote === true, "remote read from the place when no flag");
assert(jobspipe?.salary === null, "absent salary stays null");

// --- rows we cannot show or apply to are dropped, never guessed at ---
assert(normalizeJobRow({ title: "Engineer" }) === null, "no URL dropped");
assert(normalizeJobRow({ title: "Engineer", url: "ftp://x.example/1" }) === null, "non-http URL dropped");
assert(normalizeJobRow({ url: "https://x.example/1" }) === null, "no title dropped");
assert(normalizeJobRow("not an object") === null, "garbage dropped");
assert(
  normalizeJobRow({ title: "Engineer", url: "https://careers.example.com/1" })?.company === "Example",
  "company derived from the URL when absent"
);
assert(
  normalizeJobRow({ title: "Engineer", url: "https://x.example/1", posted_at: "2099-01-01" })?.postedAt === null,
  "future date rejected"
);
assert(
  normalizeJobRow({ title: "Engineer", url: "https://x.example/1", posted_at: "not a date" })?.postedAt === null,
  "unparseable date treated as absent"
);

// --- ranking: a real CV match outranks an unrelated title ---
const cv = {
  rawText:
    "Senior React engineer. Built design systems in TypeScript on Node.js. Managed a team of four.",
};
const ranked = rankTregJobs(
  cv,
  [
    { url: "https://x.example/a", title: "Senior Accountant", description: "Own the ledger, close and audits." },
    { url: "https://x.example/b", title: "React Engineer", description: "React and TypeScript design systems on Node.js." },
    { url: "https://x.example/b", title: "React Engineer duplicate", description: "same URL" },
  ],
  2
);
assert(ranked.length === 2, "duplicates by URL removed");
assert(ranked[0].row.url === "https://x.example/b", "matching job ranks first");
assert(ranked[0].fit > ranked[1].fit, "fit separates the rows");
assert(ranked[0].basis === "description", "description basis");
assert(Array.isArray(ranked[0].matched), "matched skills listed");

// Title-only rows still score, with no invented percent. Title scoring reads
// the structured CV, not rawText.
const titleOnly = matchTregJob(
  { skills: [{ skills: ["React", "Node.js"] }], work: [{ position: "Software Engineer" }] },
  { title: "React Engineer", url: "https://x.example/c" }
);
assert(titleOnly.basis === "title", "title basis without a description");
assert(titleOnly.fit >= 1, "title overlap scores");

// --- digest rows keep the JSearch field names ---
const digest = toDigestRow(theirstack);
assert(digest.id === theirstack.id, "digest id");
assert(digest.applyLink === theirstack.url, "digest apply link");
assert(digest.city === "Berlin", "digest city");
assert(digest.country === "Germany", "digest country");
assert(digest.title === theirstack.title, "digest title");

// --- no token: a clear error, never a crash, so callers can fall back ---
if (tregEnabled()) {
  console.log("TREG_JOBS set: skipping the no-token assertions");
} else {
  let message = "";
  try {
    await tregCall("treg.companies.jobs.search", { body: { title: "engineer" } });
  } catch (error) {
    message = error.message;
  }
  assert(/TREG_JOBS/.test(message), "call without a token names the missing env var");

  const cvSearch = await searchJobsForCV(
    { work: [{ position: "Software Engineer" }] },
    {}
  );
  assert(cvSearch.jobs.length === 0, "no token yields no jobs");
  assert(cvSearch.errors.length > 0, "no token is reported, not thrown");
}

console.log("treg check OK");
