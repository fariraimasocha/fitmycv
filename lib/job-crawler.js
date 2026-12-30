// Crawls jobs off the public feeds of seven hiring systems (see FEEDS) and
// shapes them for the shared Job pool. Also owns the read-time paywall
// (`publicJob`): parsing and gating live together because the gate has to undo
// what the parse found.
//
// The feeds are free and need no key. They answer per company, so a crawl only
// covers employers we already know: the ones in content/ plus the ones the pool
// has seen.

// Relative, not "@/lib/groq": `npm run check:jobs` runs this file under plain node.
import { ATS_COMPANIES } from "../content/ats-companies.js";
import { JOB_BOARDS } from "../content/job-boards.js";
import { REMOTE_COMPANIES } from "../content/remote-companies.js";
import { countryInText } from "./countries.js";
import { chat, MODEL_FAST } from "./groq.js";
import { textFromHtml } from "./job-extract.js";

// Stops one employer with hundreds of openings filling the board. Up to half
// the places go to remote roles first, since most users look for those.
const MAX_PER_COMPANY = 50;
const REMOTE_FIRST = 25;
// A Worker has 128MB in total and some boards send over 9MB of JSON, which
// takes several times that once parsed. Few at a time, and none over the cap.
const FEED_CONCURRENCY = 2;
const MAX_FEED_BYTES = 5 * 1024 * 1024;
// Rippling and Workday need one request per posting for its text. Both caps
// cover new postings only. What does not fit is picked up on the next visit.
const DETAILS_PER_BOARD = 20;
const DETAILS_PER_RUN = 200;
// Workday never lists a whole board cheaply, so its stored jobs are checked
// one by one, a few per visit.
const CLOSED_CHECKS_PER_BOARD = 15;
// Users share the Groq limit, so a run may only send it this many new jobs.
const ENRICH_PER_RUN = 60;
// No new board starts after this. The rest stay due for the next run.
const RUN_BUDGET_MS = 8 * 60 * 1000;
// Feeds list postings that opened years ago. Past this the listing is almost
// certainly filled or pulled.
const MAX_AGE_DAYS = 60;
const SNIPPET_CHARS = 300;
export const MAX_DESCRIPTION_CHARS = 15_000;
// 15 jobs per request keeps each prompt small enough that the model stays
// accurate.
const ENRICH_BATCH = 15;

// [host regex, pathname regex, source label, where the company slug comes from].
// The capture group is the company slug, taken from the pathname unless the
// entry says "host". Anything that doesn't match is skipped, never guessed at.
const URL_PATTERNS = [
  [/^boards\.greenhouse\.io$/, /^\/([^/]+)\/jobs\/[^/]+/, "greenhouse"],
  [/^job-boards\.greenhouse\.io$/, /^\/([^/]+)\/jobs\/[^/]+/, "greenhouse"],
  [/^jobs\.lever\.co$/, /^\/([^/]+)\/[^/]+/, "lever"],
  [/^jobs\.ashbyhq\.com$/, /^\/([^/]+)\/[^/]+/, "ashby"],
  [/^apply\.workable\.com$/, /^\/([^/]+)\/j\/[^/]+/, "workable"],
  [/^jobs\.smartrecruiters\.com$/, /^\/([^/]+)\/[^/]+/, "smartrecruiters"],
  [/^ats\.rippling\.com$/, /^\/(?:[a-z]{2}-[A-Z]{2}\/)?([^/]+)\/jobs\/[^/]+/, "rippling"],
  [/^([^.]+)\.recruitee\.com$/, /^\/o\/[^/]+/, "recruitee", "host"],
  // Workday puts the employer in the subdomain. The path match only proves the
  // page is a posting rather than a board index or a search result.
  [/^([^.]+)\.wd\d+\.myworkdayjobs\.com$/, /\/job\/[^/]+/, "workday", "host"],
];

// ATS pages carry wide social banners and the ATS's own branding next to the
// employer's mark. Only three URL shapes are company logos. Rejected on
// purpose: ashby org-theme-social (wide banner), org-theme-wordmark (illegible
// at 40px), greenhouse job_board_configurations, and jobs.lever.co/img/* which
// is Lever's logo, not the employer's.
export function logoFromImage(image) {
  let u;
  try {
    u = new URL(String(image ?? ""));
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;
  if (/(^|\.)lever-client-logos\.s3[.-]/.test(u.hostname)) return u.href;
  if (/recruiting\.cdn\.greenhouse\.io$/.test(u.hostname) && u.pathname.includes("/logos/")) return u.href;
  if (u.hostname === "app.ashbyhq.com" && u.pathname.includes("/org-theme-logo/")) return u.href;
  return null;
}

// First allowlisted URL wins.
export function logoFromImages(urls) {
  for (const url of urls ?? []) {
    const href = typeof url === "string" ? url : url?.url;
    const logo = logoFromImage(href);
    if (logo) return logo;
  }
  return null;
}

function httpsUrlsFromHtml(html) {
  const normalized = String(html ?? "").replace(/\\\//g, "/");
  const found = normalized.match(/https:\/\/[^\s"'<>\\]+/g) ?? [];
  return [...new Set(found.map((u) => u.replace(/[),.;]+$/, "")))];
}

export function boardUrl(source, companySlug) {
  const slug = encodeURI(String(companySlug ?? "").trim());
  if (!slug) return null;
  if (source === "greenhouse") return `https://job-boards.greenhouse.io/${slug}`;
  if (source === "lever") return `https://jobs.lever.co/${slug}`;
  if (source === "ashby") return `https://jobs.ashbyhq.com/${slug}`;
  if (source === "workable") return `https://apply.workable.com/${slug}`;
  if (source === "smartrecruiters") return `https://jobs.smartrecruiters.com/${slug}`;
  if (source === "recruitee") return `https://${slug}.recruitee.com`;
  if (source === "rippling") return `https://ats.rippling.com/${slug}`;
  // Workday board indexes are behind a tenant-specific path we can't derive,
  // and a company-site posting is already the company's own page. In both cases
  // logoForCompany falls back to the posting URL.
  return null;
}

// Inverse of boardUrl: which ATS a URL belongs to and the employer slug it
// encodes, read from a board index or a posting. Null when the host is not one
// we can read a slug off. Used to verify the remote company directory.
export function parseBoardUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }
  const host = parsed.hostname.replace(/^www\./, "");
  const path = parsed.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  // Workday and Rippling put the language first: /en-US/Careers.
  if (/^[a-z]{2}-[a-z]{2}$/i.test(path[0] ?? "")) path.shift();
  const first = path[0] ?? null;
  if (["embed", "jobs", "j"].includes(String(first ?? "").toLowerCase())) return null;
  if (host === "boards.greenhouse.io" || host === "job-boards.greenhouse.io") {
    return first ? { source: "greenhouse", companySlug: first } : null;
  }
  if (host === "jobs.lever.co") return first ? { source: "lever", companySlug: first } : null;
  if (host === "jobs.ashbyhq.com") return first ? { source: "ashby", companySlug: first } : null;
  if (host === "apply.workable.com") return first ? { source: "workable", companySlug: first } : null;
  if (host === "jobs.smartrecruiters.com") return first ? { source: "smartrecruiters", companySlug: first } : null;
  if (host === "ats.rippling.com") return first ? { source: "rippling", companySlug: first } : null;
  const recruitee = /^([^.]+)\.recruitee\.com$/.exec(host);
  if (recruitee) return { source: "recruitee", companySlug: recruitee[1] };
  // The feed needs the career site too: an employer can run several.
  const wd = /^([^.]+)\.wd\d+\.myworkdayjobs\.com$/.exec(host);
  if (wd) return { source: "workday", companySlug: wd[1], ...(first && first !== "job" ? { host, site: first } : {}) };
  return null;
}

const LOGO_FETCH_HEADERS = {
  "User-Agent": "Mozilla/5.0 (compatible; FitMyCV/1.0; +https://www.fitmycv.com)",
  Accept: "text/html",
};

export async function logoFromPage(url) {
  if (!url) return null;
  try {
    const res = await fetch(url, {
      headers: LOGO_FETCH_HEADERS,
      redirect: "follow",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    return logoFromImages(httpsUrlsFromHtml(await res.text()));
  } catch {
    return null;
  }
}

// One company, a few URLs. The posting page first (the feed already proved it
// exists), then the board index, because some Greenhouse job pages are a
// client render with the logo only on the board.
export async function logoForCompany(job) {
  const urls = [job?.url, boardUrl(job?.source, job?.companySlug)];
  if (job?.source === "greenhouse" && job?.companySlug) {
    urls.push(`https://boards.greenhouse.io/${encodeURI(job.companySlug)}`);
  }
  const seen = new Set();
  for (const url of urls) {
    if (!url || seen.has(url)) continue;
    seen.add(url);
    const logo = await logoFromPage(url);
    if (logo) return logo;
  }
  return null;
}

async function mapPool(items, n, fn) {
  const ret = new Array(items.length);
  let i = 0;
  async function worker() {
    while (i < items.length) {
      const idx = i++;
      ret[idx] = await fn(items[idx], idx);
    }
  }
  await Promise.all(Array.from({ length: Math.min(n, items.length) || 0 }, worker));
  return ret;
}

// logoFromImage only knows marks served by these three.
const LOGO_SOURCES = ["greenhouse", "lever", "ashby"];

// The feeds carry no logo. One HTML fetch per company recovers the mark for
// every posting at that employer.
export async function fillMissingLogos(jobs) {
  const byCompany = new Map();
  for (const job of jobs ?? []) {
    if (job.logo || !job.companySlug || !LOGO_SOURCES.includes(job.source)) continue;
    const key = `${job.source}:${job.companySlug}`;
    if (!byCompany.has(key)) byCompany.set(key, job);
  }
  const logos = new Map();
  await mapPool([...byCompany.entries()], 6, async ([key, job]) => {
    const logo = await logoForCompany(job);
    if (logo) logos.set(key, logo);
  });
  let filled = 0;
  for (const job of jobs ?? []) {
    if (job.logo) continue;
    const logo = logos.get(`${job.source}:${job.companySlug}`);
    if (!logo) continue;
    job.logo = logo;
    filled++;
  }
  return { companies: byCompany.size, filled };
}

// Existing rows were crawled before we stored logos. Same fetch as the live
// crawl, keyed by employer so 12 Railway postings cost one request.
export async function backfillStoredLogos(Job, { limit = 200 } = {}) {
  const missing = await Job.find({ source: { $in: LOGO_SOURCES }, logo: null })
    .select("url companySlug source")
    .lean();
  const byCompany = new Map();
  for (const job of missing) {
    if (!job.companySlug) continue;
    const key = `${job.source}:${job.companySlug}`;
    if (!byCompany.has(key)) byCompany.set(key, job);
  }
  const companies = [...byCompany.entries()].slice(0, limit);
  let updated = 0;
  await mapPool(companies, 6, async ([, job]) => {
    const logo = await logoForCompany(job);
    if (!logo) return;
    const result = await Job.updateMany(
      { source: job.source, companySlug: job.companySlug, $or: [{ logo: null }, { logo: { $exists: false } }] },
      { $set: { logo } }
    );
    updated += result.modifiedCount ?? 0;
  });
  return { missing: missing.length, companies: companies.length, updated };
}

// Order matters: "Product Designer" is Design, not Product, and "Data Engineer"
// is Data, not Engineering. First match wins, so the specific buckets come
// before the broad ones. Engineering appears twice for that reason: the job
// names first, then words other teams use too ("Platform", "Security").
const CATEGORY_RULES = [
  ["Design", /\b(designer|design systems?|ux|ui|user experience|user interface|graphic|illustrat\w*)\b/i],
  // Must name an actual data or ML role. A bare "AI" or "data" matches far too
  // much: "Frontend Engineer (AI-Native)" and "Backend Engineer, Databases" are
  // engineering roles that merely mention the words.
  [
    "Data & AI",
    /\b(data (?:engineer|scientist|analyst|architect|platform)|data science|machine learning|ml (?:engineer|scientist|ops)|ai (?:engineer|researcher|scientist)|research scientist|analytics engineer|nlp|computer vision|deep learning)\b/i,
  ],
  ["Product", /\b(product manager|product owner|product lead|product marketing|program manager|tpm|pm)\b/i],
  ["Sales", /\b(sales|account (?:executive|manager|director)|business development|partnerships?|sdr|bdr|pre-?sales)\b/i],
  ["Engineering", /\b(engineer(?:ing)?|developer|programmer|sre|devops|backend|frontend|full.?stack|qa|ios|android|sysadmin)\b/i],
  ["Marketing", /\b(marketing|marketer|seo|content|copywriter|brand|social media|communications|growth|editor|writer)\b/i],
  ["Customer support", /\b(customer|client (?:success|service|support)|support|help ?desk|service desk|call cent(?:er|re))\b/i],
  ["Finance", /\b(finance|financial|accountant|accounting|accounts (?:payable|receivable)|controller|payroll|tax|treasury|audit(?:or)?|bookkeeper|actuar\w*|fp&a)\b/i],
  ["People & HR", /\b(recruiter|recruiting|talent|human resources|hr|people (?:partner|operations|ops|manager)|hrbp)\b/i],
  ["Legal", /\b(legal|lawyer|attorney|counsel|paralegal|compliance|privacy)\b/i],
  ["Healthcare", /\b(nurse|nursing|physician|doctor|clinical|clinician|therapist|pharmac\w*|dental|dentist|dietitian|medical|patient|caregiver|psycholog\w*|psychiatr\w*)\b/i],
  ["Education", /\b(teacher|tutor|instructor|lecturer|professor|curriculum|teaching)\b/i],
  ["Engineering", /\b(architect|mobile|platform|infrastructure|security|network|technician)\b/i],
  ["Operations", /\b(operations|operator|logistics|supply chain|procurement|warehouse|project manager|office manager|administrator|administrative|assistant|coordinator|buyer|planner)\b/i],
];
export const CATEGORIES = [...new Set(CATEGORY_RULES.map(([name]) => name)), "Other"];

export const EMPLOYMENT_TYPES = ["Full time", "Part time", "Contract", "Internship"];

// The model drifts off the enum it is given: one crawl produced "Full time",
// "Full Time", "Full-time", "Full-Time", "FullTime", "full time" and
// "Full-Time (Remote)" for the same thing. Normalise here so the value is
// filterable instead of trusting the prompt.
export function normaliseEmploymentType(value) {
  const v = String(value ?? "").toLowerCase().replace(/[^a-z]/g, "");
  if (!v) return null;
  if (v.startsWith("fulltime")) return "Full time";
  if (v.startsWith("parttime")) return "Part time";
  if (v.startsWith("contract") || v.startsWith("freelance") || v.startsWith("temporary")) return "Contract";
  if (v.startsWith("intern")) return "Internship";
  // Rippling: SALARIED_FT, HOURLY_PT. Recruitee: "permanent".
  if (/^(salaried|hourly)ft/.test(v) || v === "permanent") return "Full time";
  if (/^(salaried|hourly)pt/.test(v)) return "Part time";
  return null;
}

export function categorise(title) {
  const t = String(title ?? "");
  for (const [name, re] of CATEGORY_RULES) if (re.test(t)) return name;
  return "Other";
}

function escapeRegex(str) {
  return String(str ?? "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// "acme-corp" → "Acme Corp". Slugs that already carry casing ("PostHog") are
// left alone. re-casing them reads worse than the original.
export function companyFromSlug(slug) {
  const s = String(slug ?? "").trim();
  if (!s) return "";
  if (/[A-Z]/.test(s)) return s.replace(/[-_]+/g, " ").trim();
  return s
    .split(/[-_]+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(" ");
}

// Splits a URL into the pieces the pool needs, or null if it isn't a job page
// on an ATS we understand.
export function parseAtsUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }
  const host = parsed.hostname.replace(/^www\./, "");
  for (const [hostRe, pathRe, source, slugFrom] of URL_PATTERNS) {
    const hostMatch = hostRe.exec(host);
    if (!hostMatch) continue;
    const m = parsed.pathname.match(pathRe);
    if (!m) return null;
    const companySlug = decodeURIComponent(slugFrom === "host" ? hostMatch[1] : m[1]);
    // Greenhouse's embed/board index pages aren't postings.
    if (["embed", "jobs", "j"].includes(companySlug.toLowerCase())) return null;
    const company = companyFromSlug(companySlug);
    if (!company) return null;
    // Drop tracking params so the same posting dedupes to one row.
    return {
      url: `${parsed.origin}${parsed.pathname}`.replace(/\/$/, ""),
      companySlug,
      company,
      source,
    };
  }
  return null;
}

// Matches the company however it's written in a title: "Acme Corp", "acme-corp",
// "acme_corp", "AcmeCorp".
function companyPattern(company, companySlug) {
  const words = String(companySlug || company)
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map(escapeRegex);
  if (words.length === 0) return null;
  // A single concatenated token ("capitalone", "unitedhealthgroup") still has to
  // match the spaced form a title uses ("Capital One"), or a free viewer reads
  // the employer we charge for. Domain-derived slugs are concatenated far more
  // often than ATS ones, so this is load-bearing for source "company".
  // Letters joined by optional separators, and only for tokens long enough that
  // the match can't be a coincidence.
  if (words.length === 1 && words[0].length >= 6) return words[0].split("").join("[-_\\s]*");
  return words.join("[-_\\s]*");
}

// Removes the company from a job title. This is a paywall concern, not a
// cosmetic one: ATS titles routinely read "Senior Engineer - Acme", so leaving
// the title untouched would hand a locked company name straight to a free user.
export function stripCompanyFromTitle(title, company, companySlug) {
  let t = String(title ?? "").trim();
  // Greenhouse renders "Job Application for {Title} at {Company}".
  t = t.replace(/^job application for\s+/i, "");
  const pat = companyPattern(company, companySlug);
  if (!pat) return t.trim();
  // "Title at Acme" / "Title - Acme" / "Title | Acme" / "Title @ Acme"
  t = t.replace(new RegExp(`\\s*(?:[-|@:]|\\bat\\b)\\s*${pat}[.,]?\\s*$`, "i"), "");
  // "Acme - Title" / "Acme, Inc.: Title"
  t = t.replace(new RegExp(`^\\s*${pat}[.,]?\\s*[-|:@]\\s*`, "i"), "");
  // ponytail: nuke any leftover mention. Over-eager when the company name is a
  // common word ("Ramp"), but erring toward a clipped title beats leaking a
  // paid field. Narrow it if titles start coming out mangled.
  t = t.replace(new RegExp(pat, "gi"), " ");
  return tidy(t);
}

// Backstop for the case the slug can't cover: the title spells the company
// differently than its URL slug does. "its" vs "Intelligent Technical
// Solutions", "freshprints" vs "Fresh Prints", or a slug holding only the first
// word ("sunrise" of "Sunrise Robotics Corporation"). In an ATS title, "at" and
// "@" mark the employer, so everything after the first one goes regardless of
// spelling. "-" is deliberately excluded: it separates role qualifiers at least
// as often as it precedes a company ("Engineer - Backend").
function dropEmployerSuffix(title) {
  return tidy(String(title ?? "").replace(/\s+(?:@|\bat\b)\s+.+$/i, ""));
}

function tidy(t) {
  return t
    .replace(/\s{2,}/g, " ")
    .replace(/^[\s\-|:@,.]+|[\s\-|:@,.]+$/g, "")
    .trim();
}

// The single choke point between a Job document and the wire.
//
// A CSS blur is not a paywall. anything in the DOM is readable in devtools, so
// the three paid fields have to be absent from the response, not hidden in it:
// the company, the apply URL (its href is boards.greenhouse.io/acme/..., which
// leaks the company on its own), and the company inside the title.
export function publicJob(job, isPremium) {
  const shared = {
    id: String(job._id ?? job.id ?? ""),
    remote: job.remote ?? true,
    // postedAt is the real publication date or null; listedAt is when we first
    // saw it. The card shows the former when known and falls back to the latter.
    postedAt: job.postedAt ?? null,
    listedAt: job.crawledAt ?? null,
    source: job.source ?? null,
    category: job.category ?? "Other",
    // Location, salary and contract type describe the role, not the employer,
    // so they stay visible on the free tier. Only the company and the apply
    // link are held back.
    location: job.location ?? null,
    salary: job.salary ?? null,
    employmentType: job.employmentType ?? null,
  };
  if (isPremium) {
    return {
      ...shared,
      title: job.title,
      company: job.company,
      applyUrl: job.url,
      snippet: job.snippet ?? "",
      // A logo identifies the employer just as plainly as the name, so it sits
      // behind the paywall with the rest.
      logo: job.logo ?? null,
      locked: false,
    };
  }
  // The snippet is scraped page prose and names the employer all over the place
  // ("we at Acme", careers@acme.com, the page header). Stripping it is
  // whack-a-mole, so free viewers don't get it at all. the title is the value.
  return {
    ...shared,
    // Twice, because the slug and the name can differ: "hiretual-3" is hireEZ.
    title: dropEmployerSuffix(
      stripCompanyFromTitle(stripCompanyFromTitle(job.title, job.company, job.companySlug), job.company)
    ),
    company: null,
    applyUrl: null,
    snippet: null,
    logo: null,
    locked: true,
  };
}

// Placeholder and navigation titles, not postings.
const JUNK_TITLES = /^(page_?title|untitled|job|jobs|careers|home|null|undefined)$/i;

export function parseAtsResult(result) {
  const parsed = parseAtsUrl(result?.url);
  if (!parsed) return null;
  const rawTitle = String(result?.title ?? "").trim();
  if (!rawTitle) return null;
  const text = String(result?.text ?? "");
  // Keep the company in the stored title. publicJob strips it per viewer.
  const title = rawTitle.replace(/^job application for\s+/i, "").trim();
  // Check the junk guard against what a locked viewer would actually see:
  // "Careers at BoxCast" reads fine raw but strips down to a useless "Careers".
  const visible = dropEmployerSuffix(title);
  if (
    title.length < 3 ||
    visible.length < 3 ||
    JUNK_TITLES.test(title) ||
    JUNK_TITLES.test(visible) ||
    !/\p{L}/u.test(visible)
  ) {
    return null;
  }
  let published = result?.publishedDate ? new Date(result.publishedDate) : null;
  if (published && Number.isNaN(published.getTime())) published = null;
  // Drop postings we KNOW are stale. An unknown date can't be judged, so it
  // passes. the 30-day TTL on Job sweeps those up instead.
  if (published && Date.now() - published.getTime() > MAX_AGE_DAYS * 864e5) return null;
  return {
    ...parsed,
    title,
    category: categorise(title),
    // Filled by fillMissingLogos.
    logo: null,
    remote: /\bremote\b/i.test(`${rawTitle} ${text}`),
    snippet: text.replace(/\s+/g, " ").trim().slice(0, SNIPPET_CHARS),
    // Not persisted: handed to the enrichment pass, then dropped.
    _text: text.replace(/\s+/g, " ").trim().slice(0, 1200),
    // Null when the feed gives no date. Inventing one would put a false "Today"
    // on a month-old post.
    // crawledAt is the sort key instead; it's always populated.
    postedAt: published,
  };
}

// Answered 429, or a block page. Not the board's fault, so it is only put off.
export class FeedBusyError extends Error {}

/** ISO code from a feed's country field, else its location line, else null. */
export function countryFrom(country, location) {
  const code = String(country ?? "").trim().toLowerCase();
  if (/^[a-z]{2}$/.test(code)) return code === "uk" ? "gb" : code;
  return countryInText(country) ?? countryInText(location);
}

// "Posted Today", "Posted 20 Days Ago". "30+ Days Ago" is no date.
function workdayDate(postedOn, now) {
  const text = String(postedOn ?? "");
  const days = /today/i.test(text) ? 0 : /yesterday/i.test(text) ? 1 : Number(/(\d+) days? ago/i.exec(text)?.[1] ?? NaN);
  return Number.isNaN(days) ? null : new Date(now - days * 864e5);
}

const isRemoteText = (...parts) => {
  const text = parts.filter(Boolean).join(" ");
  return /\bremote\b/i.test(text) && !/\b(hybrid|not remote|non-?remote)\b/i.test(text);
};

const money = (n) => Number(n).toLocaleString("en-US");

const workdayApi = ({ host, companySlug, site }) =>
  `https://${host}/wday/cxs/${encodeURIComponent(companySlug)}/${encodeURIComponent(site)}`;

const WORKDAY_PAGE = 20;
const RIPPLING_API = "https://api.rippling.com/platform/api/ats/v1/board";

// One entry per hiring system.
//   url       the feed address, or `load` when it takes more than one GET
//   postings  the array inside the payload, undefined when the shape is wrong
//   read      one posting to common fields. `text` is a function, so only the
//             postings we keep pay for turning HTML into text
//   path      the posting's address under the board URL
//   detail    for feeds that list postings without their text
//   partial   the feed does not list every open posting
const FEEDS = {
  greenhouse: {
    url: ({ companySlug }) => `https://boards-api.greenhouse.io/v1/boards/${companySlug}/jobs?content=true`,
    // The biggest boards still fit without their descriptions.
    smallUrl: ({ companySlug }) => `https://boards-api.greenhouse.io/v1/boards/${companySlug}/jobs`,
    postings: (payload) => payload?.jobs,
    path: (id) => `/jobs/${id}`,
    read: (job) => ({
      id: job.id,
      title: job.title,
      location: job.location?.name,
      remote: isRemoteText(job.location?.name, job.title),
      publishedDate: job.first_published,
      // The HTML arrives entity-encoded: one pass decodes it, one strips the tags.
      text: job.content ? () => textFromHtml(textFromHtml(job.content)) : null,
    }),
    detail: async (board, posting) => ({
      text: textFromHtml(
        textFromHtml((await fetchFeed(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board.companySlug)}/jobs/${posting.id}`))?.content)
      ),
    }),
  },
  lever: {
    url: ({ companySlug }) => `https://api.lever.co/v0/postings/${companySlug}?mode=json`,
    postings: (payload) => (Array.isArray(payload) ? payload : undefined),
    path: (id) => `/${id}`,
    read: (job) => ({
      id: job.id,
      title: job.text,
      location: job.categories?.location,
      country: job.country,
      remote: job.workplaceType === "remote",
      employmentType: job.categories?.commitment,
      publishedDate: job.createdAt,
      text: () =>
        [
          job.descriptionPlain,
          ...(job.lists ?? []).map((list) => `${list.text}\n${textFromHtml(list.content)}`),
          job.additionalPlain,
        ]
          .filter(Boolean)
          .join("\n"),
    }),
  },
  ashby: {
    url: ({ companySlug }) => `https://api.ashbyhq.com/posting-api/job-board/${companySlug}?includeCompensation=true`,
    postings: (payload) => payload?.jobs?.filter((job) => job.isListed !== false),
    path: (id) => `/${id}`,
    read: (job) => ({
      id: job.id,
      title: job.title,
      location: job.location,
      country: job.address?.postalAddress?.addressCountry,
      // isRemote is also true on some hybrid roles, so workplaceType decides.
      remote: job.workplaceType ? job.workplaceType === "Remote" : job.isRemote === true,
      employmentType: job.employmentType,
      salary: job.compensation?.scrapeableCompensationSalarySummary,
      publishedDate: job.publishedAt,
      text: () => job.descriptionPlain,
    }),
  },
  workable: {
    url: ({ companySlug }) => `https://apply.workable.com/api/v1/widget/accounts/${companySlug}?details=true`,
    postings: (payload) => payload?.jobs,
    company: (payload) => payload?.name,
    path: (id) => `/j/${id}`,
    read: (job) => ({
      id: job.shortcode,
      title: job.title,
      location: [job.city, job.country].filter(Boolean).join(", "),
      country: job.locations?.[0]?.countryCode || job.country,
      remote: job.telecommuting === true,
      employmentType: job.employment_type,
      publishedDate: job.published_on,
      text: () => textFromHtml(job.description),
    }),
  },
  recruitee: {
    url: ({ companySlug }) => `https://${companySlug}.recruitee.com/api/offers/`,
    postings: (payload) => payload?.offers?.filter((offer) => !offer.status || offer.status === "published"),
    company: (payload) => payload?.offers?.[0]?.company_name,
    path: (id) => `/o/${id}`,
    read: (job) => ({
      id: job.slug,
      title: job.title,
      location: job.location,
      country: job.country_code,
      remote: job.remote === true,
      employmentType: job.employment_type_code,
      salary:
        Number(job.salary?.min) > 0 && Number(job.salary?.max) > 0
          ? `${job.salary.currency ?? ""} ${money(job.salary.min)} - ${money(job.salary.max)}${job.salary.period ? ` per ${job.salary.period}` : ""}`.trim()
          : null,
      publishedDate: String(job.published_at ?? "").replace(" UTC", "Z").replace(" ", "T"),
      text: () => textFromHtml(`${job.description ?? ""}\n${job.requirements ?? ""}`),
    }),
  },
  rippling: {
    url: ({ companySlug }) => `${RIPPLING_API}/${companySlug}/jobs`,
    postings: (payload) => (Array.isArray(payload) ? payload : undefined),
    path: (id) => `/jobs/${id}`,
    read: (job) => ({
      id: job.uuid,
      title: job.name,
      location: job.workLocation?.label,
      remote: isRemoteText(job.workLocation?.label, job.name),
    }),
    detail: async (board, posting) => {
      const job = await fetchFeed(`${RIPPLING_API}/${encodeURIComponent(board.companySlug)}/jobs/${posting.id}`);
      return {
        text: textFromHtml(`${job?.description?.role ?? ""}\n${job?.description?.company ?? ""}`),
        employmentType: job?.employmentType?.label,
        publishedDate: job?.createdOn,
      };
    },
  },
  workday: {
    partial: true,
    // ponytail: the two newest pages of what can be thousands of postings.
    // Daily visits keep up with most employers. Page deeper if one is missed.
    load: async (board) => {
      const jobs = [];
      for (let offset = 0; offset < WORKDAY_PAGE * 2; offset += WORKDAY_PAGE) {
        const page = await fetchFeed(`${workdayApi(board)}/jobs`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ appliedFacets: {}, limit: WORKDAY_PAGE, offset, searchText: "" }),
        });
        if (!Array.isArray(page?.jobPostings)) return {};
        jobs.push(...page.jobPostings);
        if (page.jobPostings.length < WORKDAY_PAGE) break;
      }
      return { jobs };
    },
    postings: (payload) => payload?.jobs?.filter((job) => job.externalPath),
    path: (id) => id,
    read: (job, now) => ({
      id: job.externalPath,
      title: job.title,
      location: job.locationsText,
      remote: isRemoteText(job.locationsText, job.title),
      employmentType: job.timeType,
      publishedDate: workdayDate(job.postedOn, now),
    }),
    detail: async (board, posting) => {
      const info = (await fetchFeed(`${workdayApi(board)}${posting.id}`))?.jobPostingInfo;
      return {
        text: textFromHtml(info?.jobDescription),
        location: info?.location,
        country: info?.jobRequisitionLocation?.country?.alpha2Code,
        // Each employer words this its own way. Only a plain "remote" counts.
        ...(info?.remoteType ? { remote: /^(fully )?(remote|virtual)$/i.test(info.remoteType.trim()) } : {}),
        employmentType: info?.timeType,
        publishedDate: info?.startDate,
      };
    },
  },
};
export const FEED_SOURCES = Object.keys(FEEDS);

/** The last part of a posting's address, which names it on its own board. */
const postingId = (url) => {
  try {
    return decodeURIComponent(new URL(url).pathname.split("/").filter(Boolean).at(-1) ?? "").toLowerCase();
  } catch {
    return "";
  }
};

function postingUrl(board, id) {
  const base =
    board.source === "workday"
      ? `https://${board.host}/${encodeURIComponent(board.site)}`
      : boardUrl(board.source, board.companySlug);
  return `${base}${FEEDS[board.source].path(id)}`;
}

function withText(row, text) {
  const clean = String(text ?? "").trim().slice(0, MAX_DESCRIPTION_CHARS);
  const flat = clean.replace(/\s+/g, " ");
  // Pay usually sits near the end, so the model also gets the first amount.
  const pay = flat.search(/[$£€]\s?\d/);
  return {
    ...row,
    description: clean,
    snippet: flat.slice(0, SNIPPET_CHARS),
    _text: flat.slice(0, 1200) + (pay > 1200 ? ` ... ${flat.slice(pay - 100, pay + 200)}` : ""),
  };
}

/** Turns one company's feed into pool rows: recent ones, remote first, up to the cap. */
export function rowsFromFeed(board, payload, now = Date.now()) {
  const feed = FEEDS[board.source];
  const company = feed.company?.(payload)?.trim() || board.company;
  const byUrl = new Map();
  for (const posting of feed.postings(payload) ?? []) {
    const job = feed.read(posting, now);
    if (!job.id || !job.title) continue;
    const row = parseAtsResult({
      url: postingUrl(board, job.id),
      title: job.title,
      publishedDate: job.publishedDate,
    });
    // Rippling repeats a posting once per location.
    if (row && !byUrl.has(row.url)) byUrl.set(row.url, { row, job });
  }
  const newest = [...byUrl.values()].sort(
    (a, b) => (b.row.postedAt?.getTime() ?? 0) - (a.row.postedAt?.getTime() ?? 0)
  );
  const picked = new Set(newest.filter(({ job }) => job.remote).slice(0, REMOTE_FIRST));
  for (const entry of newest) {
    if (picked.size >= MAX_PER_COMPANY) break;
    picked.add(entry);
  }
  return [...picked].map(({ row, job }) => {
    const shaped = {
      ...row,
      ...(company ? { company } : {}),
      remote: Boolean(job.remote),
      location: job.location?.trim() || null,
      country: countryFrom(job.country, job.location),
      salary: job.salary || null,
      employmentType: normaliseEmploymentType(job.employmentType),
    };
    return job.text ? withText(shaped, job.text()) : { ...shaped, snippet: "", _posting: job };
  });
}

// Reads a JSON body, or returns null once it passes `maxBytes`.
export async function readJsonCapped(res, maxBytes = MAX_FEED_BYTES) {
  const decoder = new TextDecoder();
  let text = "";
  let bytes = 0;
  for await (const chunk of res.body) {
    bytes += chunk.byteLength;
    // Leaving the loop cancels the rest of the download.
    if (bytes > maxBytes) return null;
    text += decoder.decode(chunk, { stream: true });
  }
  return JSON.parse(text + decoder.decode());
}

async function fetchFeed(url, init) {
  const res = await fetch(url, {
    ...init,
    headers: { "User-Agent": LOGO_FETCH_HEADERS["User-Agent"], Accept: "application/json", ...init?.headers },
    signal: AbortSignal.timeout(20_000),
  });
  if (res.status === 429) throw new FeedBusyError("feed 429");
  if (!res.ok) {
    const error = new Error(`feed ${res.status}`);
    error.status = res.status;
    // Workday explains a removed posting in the body.
    if (res.status === 403) error.code = (await res.json().catch(() => null))?.errorCode;
    throw error;
  }
  return readJsonCapped(res);
}

async function fetchBoard(board) {
  const feed = FEEDS[board.source];
  if (feed.load) return feed.load(board);
  const safe = { ...board, companySlug: encodeURIComponent(board.companySlug) };
  let payload = await fetchFeed(feed.url(safe));
  if (!payload && feed.smallUrl) payload = await fetchFeed(feed.smallUrl(safe));
  if (!payload) throw new Error("feed too large");
  return payload;
}

/** One stable key per board. Workday employers can run several career sites. */
export const boardKey = ({ source, companySlug, site }) =>
  [source, companySlug, site].filter(Boolean).join(":").toLowerCase();

const crawlable = (board) =>
  Boolean(board?.companySlug && FEEDS[board.source] && (board.source !== "workday" || (board.host && board.site)));

/** The boards behind a list of job links, for employers users brought us. */
export const boardsFromUrls = (urls) => (urls ?? []).map(parseBoardUrl).filter(crawlable);

/** Every known board with a feed, once: the content lists plus `extra`. */
export function knownBoards(extra = []) {
  const listed = [
    ...JOB_BOARDS.map((c) => ({ url: c.url, name: c.name })),
    ...[...ATS_COMPANIES, ...REMOTE_COMPANIES].map((c) => ({ url: c.evidenceUrl, name: c.name })),
  ].map(({ url, name }) => ({ ...parseBoardUrl(url), company: name, listed: true }));
  const boards = new Map();
  for (const board of [...listed, ...extra]) {
    if (!crawlable(board)) continue;
    const key = boardKey(board);
    if (!boards.has(key)) boards.set(key, board);
  }
  return [...boards.values()];
}

/** Stored postings the board no longer lists. Only for feeds that list everything. */
export function closedUrls(board, payload, stored) {
  const feed = FEEDS[board.source];
  const postings = feed.postings(payload);
  if (feed.partial || !Array.isArray(postings)) return [];
  const open = new Set(postings.map((posting) => postingId(postingUrl(board, feed.read(posting, 0).id))));
  return stored.filter((url) => !open.has(postingId(url)));
}

/** Asks Workday about stored postings its first pages no longer show. */
async function closedWorkdayUrls(board, listed, stored) {
  const unseen = stored.filter((url) => !listed.has(postingId(url)));
  // Random, so every stored posting gets its turn over the days.
  const start = Math.floor(Math.random() * unseen.length);
  const batch = [...unseen.slice(start), ...unseen.slice(0, start)].slice(0, CLOSED_CHECKS_PER_BOARD);
  const closed = [];
  for (const url of batch) {
    const path = new URL(url).pathname;
    if (!path.includes("/job/")) continue;
    try {
      await fetchFeed(`${workdayApi(board)}${path.slice(path.indexOf("/job/"))}`);
    } catch (error) {
      if (error instanceof FeedBusyError) break;
      // 404 is an unknown posting and S22 a removed one. Any other answer
      // says nothing about the job.
      if (error.status === 404 || error.code === "S22") closed.push(url);
    }
  }
  return closed;
}

const ENRICH_PROMPT = `You extract facts from job posting pages. For each numbered posting you get the page title and the first part of its text.

Return JSON: {"jobs":[{"i":<number>,"location":<string|null>,"salary":<string|null>,"employmentType":<string|null>,"postedAt":<"YYYY-MM-DD"|null>}]}

Rules:
- Only report what the text states. Never infer, never guess, never use outside knowledge. If a field is not stated, return null.
- location: as written, e.g. "Remote - US or Canada", "London, UK", "Remote (EMEA)". Null if absent.
- salary: the range as written with its currency and period, e.g. "$190,000-$220,000 per year", "£70k-£90k". Null if absent. Never convert currencies.
- employmentType: one of "Full time", "Part time", "Contract", "Internship". Null if absent.
- postedAt: the publication date if the page states one. Null otherwise.
- Return exactly one entry per numbered posting, same numbers.`;

// Parses the model's reply into a map of index -> fields. Tolerates a missing
// or malformed response by returning an empty map: enrichment is a bonus, and
// a bad batch must never cost us the jobs themselves.
export function parseEnrichResponse(content) {
  const out = new Map();
  let parsed;
  try {
    parsed = JSON.parse(content);
  } catch {
    return out;
  }
  const clean = (v) => {
    const t = typeof v === "string" ? v.trim() : "";
    return t && t.toLowerCase() !== "null" && t.toLowerCase() !== "n/a" ? t : null;
  };
  for (const row of Array.isArray(parsed?.jobs) ? parsed.jobs : []) {
    const i = Number(row?.i);
    if (!Number.isInteger(i)) continue;
    let postedAt = null;
    if (typeof row?.postedAt === "string" && /^\d{4}-\d{2}-\d{2}$/.test(row.postedAt.trim())) {
      const d = new Date(`${row.postedAt.trim()}T00:00:00Z`);
      // A future date means the model hallucinated or misread the page.
      if (!Number.isNaN(d.getTime()) && d.getTime() <= Date.now() + 864e5) postedAt = d;
    }
    out.set(i, {
      location: clean(row?.location),
      salary: clean(row?.salary),
      employmentType: clean(row?.employmentType),
      postedAt,
    });
  }
  return out;
}

async function enrichBatch(batch) {
  const listing = batch
    .map((j, n) => `${n}. TITLE: ${j.title}\nTEXT: ${j._text ?? ""}`)
    .join("\n\n");
  const res = await chat({
    model: MODEL_FAST,
    temperature: 0,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: ENRICH_PROMPT },
      { role: "user", content: listing },
    ],
  });
  const fields = parseEnrichResponse(res.choices?.[0]?.message?.content ?? "");
  batch.forEach((job, n) => {
    const f = fields.get(n);
    if (!f) return;
    // Only fill gaps. What the feed stated is firmer than what the model read.
    job.location ??= f.location;
    job.salary ??= f.salary;
    job.employmentType ??= normaliseEmploymentType(f.employmentType);
    job.postedAt ??= f.postedAt;
  });
}

// Greenhouse has no job type field and most salaries sit in prose. One cheap
// model pass fills what the feeds leave empty.
export async function enrichJobs(jobs) {
  if (!process.env.GROQ_API_KEY) return [];
  const errors = [];
  for (let i = 0; i < jobs.length; i += ENRICH_BATCH) {
    await enrichBatch(jobs.slice(i, i + ENRICH_BATCH)).catch((error) =>
      errors.push(`enrich: ${error?.message ?? error}`)
    );
  }
  return errors;
}

// A job posted on the employer's own site and mirrored on its ATS is one job
// with two URLs, and the unique index on `url` cannot see that. Key on company,
// location and the company-stripped title instead, so "Senior Engineer at Cohere" and
// "Senior Engineer" collapse. The ATS row wins: its company comes from a URL
// slug and its logo from a known CDN, both firmer than a domain guess.
export function dedupeAcrossSources(jobs) {
  const byKey = new Map();
  for (const job of jobs ?? []) {
    const stripped = dropEmployerSuffix(
      stripCompanyFromTitle(job.title, job.company, job.companySlug)
    );
    const key = [job.company, stripped || job.title, job.location ?? ""].join("|").toLowerCase();
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, job);
      continue;
    }
    if (existing.source === "company" && job.source !== "company") byKey.set(key, job);
  }
  return [...byKey.values()];
}

/**
 * Reads one board: its open postings as rows, plus the stored ones that closed.
 * `findKnown` takes URLs and resolves to the ones already stored. Those rows skip
 * the detail request, the model and the logo fetch: all three ran when the row
 * was first seen, and repeating them used up the Groq limit that users share.
 */
export async function crawlBoard(board, { findKnown = async () => [], stored = [], budget, emptyBefore = false, now = Date.now() }) {
  const feed = FEEDS[board.source];
  const errors = [];
  const payload = await fetchBoard(board);
  const postings = feed.postings(payload);
  if (!Array.isArray(postings)) throw new Error("feed has no job list");

  const known = new Set(await findKnown(rowsUrls(board, postings, now)));
  const rows = [];
  let details = 0;
  let busy = false;
  for (const row of dedupeAcrossSources(rowsFromFeed(board, payload, now))) {
    const { _posting: posting, ...job } = row;
    const isNew = !known.has(row.url);
    if (!posting || !isNew) {
      rows.push(job);
      continue;
    }
    if (busy || details >= DETAILS_PER_BOARD || budget.details <= 0) continue;
    details++;
    budget.details--;
    try {
      const { text, ...facts } = await feed.detail(board, posting);
      if (!text) continue;
      if (facts.location) job.location = facts.location;
      if (typeof facts.remote === "boolean") job.remote = facts.remote || isRemoteText(facts.location);
      job.country = countryFrom(facts.country, job.location) ?? job.country;
      job.employmentType ??= normaliseEmploymentType(facts.employmentType);
      const posted = facts.publishedDate ? new Date(facts.publishedDate) : null;
      if (posted && !Number.isNaN(posted.getTime())) job.postedAt = posted;
      rows.push(withText(job, text));
    } catch (error) {
      if (error instanceof FeedBusyError) busy = true;
      else errors.push(`${posting.id}: ${error?.message ?? error}`);
    }
  }

  const fresh = rows.filter((row) => !known.has(row.url));
  // ponytail: a new row past the budget keeps its gaps for good. Raise
  // ENRICH_PER_RUN if too many jobs show no salary.
  const gaps = fresh.filter((row) => !row.salary || !row.employmentType).slice(0, Math.max(0, budget.enrich));
  budget.enrich -= gaps.length;
  errors.push(...(await enrichJobs(gaps)));
  const logos = await fillMissingLogos(fresh);

  // A feed can hiccup and answer with an empty list, so a board has to be
  // empty twice in a row before its jobs are taken down.
  let closed = [];
  if (feed.partial) {
    const listed = new Set(postings.map((posting) => postingId(postingUrl(board, feed.read(posting, now).id))));
    if (!busy) closed = await closedWorkdayUrls(board, listed, stored);
  } else if (postings.length > 0 || emptyBefore) {
    closed = closedUrls(board, payload, stored);
  }

  for (const row of rows) delete row._text;
  return { rows, closed, listed: postings.length, known: known.size, logos: logos.filled, errors };
}

const rowsUrls = (board, postings, now) =>
  postings.map((posting) => postingUrl(board, FEEDS[board.source].read(posting, now).id));

/**
 * One crawl run. Boards are read and saved one at a time, so memory stays flat
 * and a run that is cut short keeps what it finished.
 *   claim()               resolves to the next due board, or null
 *   save(board, result)   stores one board's result
 *   fail(board, error)    records why a board could not be read
 */
export async function crawlJobs({ claim, findKnown, storedUrls = async () => [], save, fail, now = Date.now() }) {
  const budget = { details: DETAILS_PER_RUN, enrich: ENRICH_PER_RUN };
  const totals = { boards: 0, jobs: 0, known: 0, closed: 0, logos: 0, busy: 0, errors: [] };
  const deadline = Date.now() + RUN_BUDGET_MS;

  const worker = async () => {
    while (Date.now() < deadline) {
      const board = await claim();
      if (!board) return;
      const name = boardKey(board);
      totals.boards++;
      try {
        const result = await crawlBoard(board, {
          findKnown,
          stored: await storedUrls(board),
          budget,
          emptyBefore: board.lastCount === 0,
          now,
        });
        await save(board, result);
        totals.jobs += result.rows.length;
        totals.known += result.known;
        totals.closed += result.closed.length;
        totals.logos += result.logos;
        totals.errors.push(...result.errors.map((error) => `${name}: ${error}`));
      } catch (error) {
        if (error instanceof FeedBusyError) totals.busy++;
        else totals.errors.push(`${name}: ${error?.message ?? error}`);
        await fail(board, error).catch((e) => totals.errors.push(`${name}: ${e?.message ?? e}`));
      }
    }
  };
  await Promise.all(Array.from({ length: FEED_CONCURRENCY }, worker));
  return totals;
}
