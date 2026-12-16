// treg jobs client. The app calls treg over HTTP as
// POST https://treg.to/call/<endpoint-id> with the team token in X-Treg-Token
// (https://treg.to/jobs-api). No SDK, no key of our own.
//
// Pure on purpose: no DB, no Next imports, so the self-check at the bottom runs
// under plain node and scripts/check-treg.mjs can import it without a server.

import { buildQueries, scoreJob } from "./jsearch.js";
import { scoreResumeJobMatch } from "./resume-job-match.js";

const TREG_BASE = "https://treg.to/call";
export const TREG_JOBS_ENDPOINT = "treg.companies.jobs.search";
// Per-call USD ceiling. companies.jobs.search bills per returned row
// ($0.0015 up to $0.04 depending on provider), so every call is capped.
// The cheapest route was $0.03 on 2026-12-16, so $0.02 refused every call.
export const TREG_MAX_COST_USD = 0.05;
const JOBS_LIMIT = 20;
const POSTED_WITHIN_DAYS = 14;
// One query per target title, but never all of them: each query is a paid call.
const MAX_QUERIES = 3;
const REQUEST_TIMEOUT_MS = 15000;
const SNIPPET_CHARS = 300;

export function tregToken() {
  return process.env.TREG_JOBS || process.env.TREG_TOKEN || "";
}

export function tregEnabled() {
  return Boolean(tregToken());
}

export async function tregCall(endpointId, { body, headers = {}, method } = {}) {
  const token = tregToken();
  if (!token) throw new Error("TREG_JOBS env var is not set");

  const res = await fetch(`${TREG_BASE}/${endpointId}`, {
    method: method ?? (body ? "POST" : "GET"),
    headers: {
      "X-Treg-Token": token,
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    next: { revalidate: 0 },
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    const why =
      res.status === 401
        ? "check TREG_JOBS"
        : res.status === 402
          ? text.includes("route_max_cost")
            ? "every route costs more than TREG_MAX_COST_USD"
            : "the treg balance is empty"
          : res.status === 429
            ? "rate limited"
            : "";
    throw new Error(
      `treg ${endpointId} ${res.status}${why ? ` (${why})` : ""}: ${text.slice(0, 200)}`
    );
  }

  const json = await res.json();
  // A catalog call answers {output, raw, _treg}. Keep output, fall back whole.
  return json?.output ?? json;
}

function pickValue(raw, keys) {
  for (const key of keys) {
    const value = key
      .split(".")
      .reduce((node, part) => (node == null ? node : node[part]), raw);
    if (value !== undefined && value !== null && value !== "") return value;
  }
  return null;
}

function pickString(raw, keys) {
  const value = pickValue(raw, keys);
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number") return String(value);
  return null;
}

// Provider descriptions arrive as HTML (hirebase sends full <h2>/<ul> pages).
// The snippet is shown to users and the text is scored, so strip it once here.
function stripHtml(value) {
  return String(value ?? "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function readUrl(value) {
  const text =
    typeof value === "object" && value !== null ? value.url ?? value.href : value;
  if (typeof text !== "string" || !text.trim()) return null;
  try {
    const url = new URL(text.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.href;
  } catch {
    return null;
  }
}

function readDate(value) {
  if (value === null || value === undefined || value === "") return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  // A future date is a provider typo or a re-post, not when this job opened.
  if (date.getTime() > Date.now() + 864e5) return null;
  return date;
}

function readSalary(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return `$${value.toLocaleString("en-US")}`;
  if (typeof value === "string") return value.trim() || null;
  if (typeof value !== "object") return null;
  const money = (n) => (typeof n === "number" ? n.toLocaleString("en-US") : n);
  const min = money(value.min ?? value.minimum ?? value.from ?? value.low);
  const max = money(value.max ?? value.maximum ?? value.to ?? value.high);
  const range = [min, max].filter(Boolean).join(min && max ? "-" : "");
  const currency = value.currency ?? value.currency_code ?? "";
  const period = value.period ?? value.interval ?? value.unit ?? "";
  return [currency, range, period].filter(Boolean).join(" ").trim() || null;
}

function readLocation(value, raw) {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (value && typeof value === "object") {
    const parts = [value.city, value.state ?? value.region, value.country].filter(Boolean);
    if (parts.length) return parts.join(", ");
  }
  const parts = [raw?.city, raw?.state, raw?.country].filter(
    (part) => typeof part === "string" && part.trim()
  );
  return parts.length ? parts.join(", ") : null;
}

function readRemote(raw, location) {
  const value = pickValue(raw, ["remote", "is_remote", "isRemote"]);
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    if (/remote/i.test(value)) return true;
    if (/hybrid|on[-\s]?site|office/i.test(value)) return false;
  }
  const workplace = pickString(raw, ["workplace_type", "workplaceType", "location_type"]);
  if (workplace) return /remote/i.test(workplace);
  if (/\bremote\b/i.test(String(location ?? ""))) return true;
  return null;
}

function companyFromUrl(url) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    const parts = host.split(".").filter(Boolean);
    const label = parts.length >= 2 ? parts[parts.length - 2] : parts[0];
    return label ? label[0].toUpperCase() + label.slice(1) : "Unknown";
  } catch {
    return "Unknown";
  }
}

function slugify(value) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// Providers return their own row shape, so every field is read with fallbacks
// and the raw row is kept for debugging. Null when the row can't be shown or
// applied to (no title, no usable URL).
export function normalizeJobRow(raw) {
  if (!raw || typeof raw !== "object") return null;

  const title = pickString(raw, [
    "title",
    "job_title",
    "jobTitle",
    "position",
    "role",
    "name",
  ]);
  const url = readUrl(
    pickValue(raw, [
      "url",
      "job_url",
      "jobUrl",
      "apply_url",
      "applyUrl",
      "application_url",
      "application_link",
      "absolute_url",
      "link",
      "job_apply_link",
      "source_url",
      "external_url",
    ])
  );
  if (!title || !url) return null;

  const company =
    pickString(raw, [
      "company",
      "company_name",
      "companyName",
      "employer_name",
      "employer",
      "organization",
      "org_name",
      "hiring_company.name",
    ]) ?? companyFromUrl(url);
  const location = readLocation(
    pickValue(raw, ["location_raw", "location", "job_location", "formatted_location", "place"]),
    raw
  );
  const description = stripHtml(
    pickString(raw, [
      "description",
      "job_description",
      "jobDescription",
      "content",
      "text",
      "snippet",
      "summary",
    ])
  );

  const salary =
    readSalary(pickValue(raw, ["salary", "salary_string", "salary_range", "salary_text", "compensation", "pay"])) ??
    readSalary({
      min: pickValue(raw, ["salary_min", "min_salary"]),
      max: pickValue(raw, ["salary_max", "max_salary"]),
      currency: pickValue(raw, ["salary_currency"]),
      period: pickValue(raw, ["salary_period"]),
    });

  return {
    id: String(pickValue(raw, ["id", "job_id", "jobId", "_id"]) ?? url),
    title,
    company,
    companySlug: pickString(raw, ["company_slug"]) ?? slugify(company),
    url,
    location,
    salary,
    employmentType: pickString(raw, [
      "employment_type",
      "employmentType",
      "job_type",
      "contract_type",
    ]),
    postedAt: readDate(
      pickValue(raw, [
        "posted_at",
        "postedAt",
        "published_at",
        "publishedAt",
        "date_posted",
        "datePosted",
        "posted_date",
        "created_at",
        "createdAt",
      ])
    ),
    remote: readRemote(raw, location),
    description,
    snippet: description.replace(/\s+/g, " ").trim().slice(0, SNIPPET_CHARS),
    raw,
  };
}

export async function searchTregJobs({
  title,
  country,
  remote,
  limit = JOBS_LIMIT,
  postedWithinDays = POSTED_WITHIN_DAYS,
  maxCostUsd = TREG_MAX_COST_USD,
} = {}) {
  const body = { title, limit, posted_within_days: postedWithinDays };
  if (country) body.country = String(country).toUpperCase();
  if (remote) body.remote = true;

  const output = await tregCall(TREG_JOBS_ENDPOINT, {
    body,
    headers: maxCostUsd ? { "X-Treg-Route-Max-Cost": String(maxCostUsd) } : {},
  });

  const rows = Array.isArray(output?.jobs) ? output.jobs : [];
  return rows.map(normalizeJobRow).filter(Boolean);
}

// One search per target title, in parallel, deduped by URL. Errors are
// collected rather than thrown: a digest run with two good queries and one
// failed query still sends.
export async function searchJobsForCV(cv, prefs, options = {}) {
  const queries = (options.queries ?? buildQueries(cv, prefs)).slice(0, MAX_QUERIES);
  const errors = [];
  const jobs = [];
  const seen = new Set();

  const settled = await Promise.all(
    queries.map(async (title) => {
      try {
        const rows = await searchTregJobs({
          title,
          country: prefs?.country,
          remote: prefs?.remoteOnly !== false,
          limit: options.limit,
          postedWithinDays: options.postedWithinDays,
          maxCostUsd: options.maxCostUsd,
        });
        return { title, rows };
      } catch (error) {
        return { title, error: error?.message ?? String(error) };
      }
    })
  );

  for (const item of settled) {
    if (item.error) {
      errors.push(`${item.title}: ${item.error}`);
      continue;
    }
    for (const row of item.rows) {
      if (seen.has(row.url)) continue;
      seen.add(row.url);
      jobs.push(row);
    }
  }

  return { jobs, errors, queries };
}

export function cvText(cv) {
  if (cv?.rawText) return cv.rawText;
  const parts = [];
  if (cv?.basics?.summary) parts.push(cv.basics.summary);
  for (const job of cv?.work ?? []) {
    parts.push([job.position, job.company, job.description].filter(Boolean).join(" "));
  }
  for (const group of cv?.skills ?? []) parts.push((group?.skills ?? []).join(" "));
  return parts.filter(Boolean).join("\n");
}

// Fit against the full CV when the row carries a description (the honest
// percent), else title overlap only. No model call either way.
export function matchTregJob(cv, row) {
  const text = cvText(cv);
  if (row?.description && text) {
    const match = scoreResumeJobMatch(row.description, text);
    return {
      fit: match.overall,
      basis: "description",
      matched: match.skills.strong.slice(0, 6),
      missing: match.skills.missing.slice(0, 4),
    };
  }
  return {
    fit: scoreJob(cv, {
      title: row?.title,
      highlights: { text: row?.description ? [row.description] : [] },
    }),
    basis: "title",
    matched: [],
    missing: [],
  };
}

export function rankTregJobs(cv, rows, n = 6) {
  const seen = new Set();
  const ranked = [];
  for (const row of rows ?? []) {
    if (!row?.url || seen.has(row.url)) continue;
    seen.add(row.url);
    ranked.push({ ...matchTregJob(cv, row), row });
  }
  return ranked
    .sort(
      (a, b) =>
        b.fit - a.fit ||
        (b.row.postedAt?.getTime?.() ?? 0) - (a.row.postedAt?.getTime?.() ?? 0)
    )
    .slice(0, n);
}

// Same row shape lib/jsearch.js returns, so the digest, dedup and
// JobDigestItem keep working untouched.
export function toDigestRow(row) {
  const parts = String(row?.location ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  return {
    id: row.id,
    title: row.title,
    company: row.company,
    logo: null,
    applyLink: row.url,
    city: parts[0] ?? null,
    state: parts.length > 2 ? parts[1] : null,
    country: parts.length > 1 ? parts[parts.length - 1] : null,
    isRemote: row.remote === true,
    employmentType: row.employmentType,
    postedAt: row.postedAt ? row.postedAt.toISOString() : null,
    salary: row.salary,
    highlights: { description: row.snippet ? [row.snippet] : [] },
  };
}

// Self-check: copy this file to lib/treg.mjs and run
// node --env-file=.env lib/treg.mjs
const invokedAs = process.argv[1] ?? "";
if (/(^|[/\\])treg\.mjs$/.test(invokedAs)) {
  const assert = (condition, message) => {
    if (!condition) {
      console.error("FAIL:", message);
      process.exit(1);
    }
  };
  const selfCheck = async () => {

  // Provider shapes: TheirStack-style flat snake_case.
  const theirstack = normalizeJobRow({
    job_title: "Senior Data Engineer",
    company_name: "Acme",
    url: "https://acme.example/jobs/1",
    location: "Berlin, Germany",
    date_posted: "2026-12-01",
    salary: { min: 90000, max: 120000, currency: "EUR", period: "year" },
    description: "We use Python and SQL.",
  });
  assert(theirstack?.title === "Senior Data Engineer", "theirstack title");
  assert(theirstack?.company === "Acme", "theirstack company");
  assert(theirstack?.salary.includes("90,000"), "salary range formatted");
  assert(theirstack?.postedAt instanceof Date, "posted date parsed");

  // Hirebase-style: nested company, object location, split salary fields.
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
  assert(hirebase?.location === "Austin, Texas, US", "object location");
  assert(hirebase?.salary.includes("120,000"), "split salary joined");
  assert(hirebase?.remote === true, "explicit remote flag");

  // The real hirebase shape, as returned by treg.companies.jobs.search.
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
  assert(hirebaseReal?.url === "https://www.linkedin.com/jobs/view/4499708176", "hirebase application_link");
  assert(hirebaseReal?.location === "Paris, Île-de-France, France", "hirebase location_raw");
  assert(hirebaseReal?.remote === false, "hybrid is not remote");
  assert(!/[<>]/.test(hirebaseReal?.snippet ?? ""), "HTML stripped from the snippet");
  assert(hirebaseReal?.salary.includes("42,000"), "salary_range object");

  // A row with no URL can't be saved or applied to.
  assert(normalizeJobRow({ title: "Engineer" }) === null, "missing URL rejected");
  assert(normalizeJobRow({ title: "Engineer", url: "not a url" }) === null, "garbage URL rejected");
  assert(normalizeJobRow(null) === null, "null row rejected");
  assert(
    normalizeJobRow({ title: "Engineer", url: "https://careers.example.com/1" })?.company === "Example",
    "company derived from the URL when the provider omits it"
  );

  // Ranking: the matching row outranks an unrelated one.
  const cv = {
    rawText: "Senior React and Node.js engineer. Built design systems with TypeScript.",
  };
  const ranked = rankTregJobs(
    cv,
    [
      {
        url: "https://x.example/accountant",
        title: "Senior Accountant",
        description: "Own the ledger, monthly close and audit preparation.",
      },
      {
        url: "https://x.example/react",
        title: "Senior React Engineer",
        description: "You will build design systems in React and TypeScript on Node.js.",
      },
    ],
    2
  );
  assert(ranked[0]?.row.url === "https://x.example/react", "matching job ranks first");
  assert(ranked[0]?.fit > ranked[1]?.fit, "fit separates the two rows");
  assert(ranked[0]?.basis === "description", "description basis when text is present");

  // Digest rows keep the JSearch field names.
  const digest = toDigestRow({ ...theirstack });
  assert(digest.title === "Senior Data Engineer", "digest title");
  assert(digest.applyLink === "https://acme.example/jobs/1", "digest apply link");
  assert(digest.city === "Berlin" && digest.country === "Germany", "digest location split");

  // No token, no network call.
  if (!tregEnabled()) {
    let threw = false;
    try {
      await tregCall(TREG_JOBS_ENDPOINT);
    } catch (error) {
      threw = /TREG_JOBS/.test(error.message);
    }
    assert(threw, "call without a token fails clearly");
  } else {
    console.log("TREG_JOBS set: skipping the no-token assertion");
  }

  console.log("treg self-check OK");
  };

  selfCheck().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
