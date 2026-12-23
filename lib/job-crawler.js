// Crawls remote jobs off the public Greenhouse, Lever and Ashby job feeds and
// shapes them for the shared Job pool. Also owns the read-time paywall
// (`publicJob`): parsing and gating live together because the gate has to undo
// what the parse found.
//
// The feeds are free and need no key. They answer per company, so a crawl only
// covers employers we already know: the ones in content/ plus the ones the pool
// has seen.

// Relative, not "@/lib/groq": `npm run check:jobs` runs this file under plain node.
import { ATS_COMPANIES } from "../content/ats-companies.js";
import { REMOTE_COMPANIES } from "../content/remote-companies.js";
import { chat, MODEL_FAST } from "./groq.js";
import { textFromHtml } from "./job-extract.js";

// Newest first. Stops one employer with hundreds of openings filling the board.
const MAX_PER_COMPANY = 20;
// A Worker has 128MB in total and some boards send over 9MB of JSON, which
// takes several times that once parsed. Few at a time, and none over the cap.
const FEED_CONCURRENCY = 2;
const MAX_FEED_BYTES = 5 * 1024 * 1024;
// The pool knows close to 1,000 employers, too many for one Worker request.
// Each run takes the next slice, so two runs a day get round them all in about
// four days, well inside the 30 days a row lives.
const BOARDS_PER_RUN = 120;
const RUN_MS = 12 * 60 * 60 * 1000;
// Feeds list postings that opened years ago. Past this the listing is almost
// certainly filled or pulled.
const MAX_AGE_DAYS = 60;
const SNIPPET_CHARS = 300;
// 15 jobs per request keeps each prompt small enough that the model stays
// accurate; 6 in flight keeps a ~450 job crawl inside maxDuration.
const ENRICH_BATCH = 15;
const ENRICH_CONCURRENCY = 6;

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
  const first = parsed.pathname.split("/").filter(Boolean).map(decodeURIComponent)[0] ?? null;
  if (["embed", "jobs", "j"].includes(String(first ?? "").toLowerCase())) return null;
  if (host === "boards.greenhouse.io" || host === "job-boards.greenhouse.io") {
    return first ? { source: "greenhouse", companySlug: first } : null;
  }
  if (host === "jobs.lever.co") return first ? { source: "lever", companySlug: first } : null;
  if (host === "jobs.ashbyhq.com") return first ? { source: "ashby", companySlug: first } : null;
  if (host === "apply.workable.com") return first ? { source: "workable", companySlug: first } : null;
  if (host === "jobs.smartrecruiters.com") return first ? { source: "smartrecruiters", companySlug: first } : null;
  const wd = /^([^.]+)\.wd\d+\.myworkdayjobs\.com$/.exec(host);
  if (wd) return { source: "workday", companySlug: wd[1] };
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

// The feeds carry no logo. One HTML fetch per company recovers the mark for
// every posting at that employer.
export async function fillMissingLogos(jobs) {
  const byCompany = new Map();
  for (const job of jobs ?? []) {
    if (job.logo || !job.companySlug) continue;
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
  const missing = await Job.find({ $or: [{ logo: null }, { logo: { $exists: false } }] })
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

export const CATEGORIES = ["Engineering", "Data & AI", "Design", "Product", "Other"];

// Order matters: "Product Designer" is Design, not Product, and "Data Engineer"
// is Data, not Engineering. First match wins, so the specific buckets come
// before the broad ones.
const CATEGORY_RULES = [
  ["Design", /\b(designer|design systems?|ux|ui|user experience|user interface|graphic|illustrat\w*)\b/i],
  // Must name an actual data or ML role. A bare "AI" or "data" matches far too
  // much: "Frontend Engineer (AI-Native)" and "Backend Engineer, Databases" are
  // engineering roles that merely mention the words.
  [
    "Data & AI",
    /\b(data (?:engineer|scientist|analyst|architect|platform)|data science|machine learning|ml (?:engineer|scientist|ops)|ai (?:engineer|researcher|scientist)|research scientist|analytics engineer|nlp|computer vision|deep learning)\b/i,
  ],
  ["Product", /\b(product manager|product owner|product lead|product marketing|program manager|\btpm\b|\bpm\b)\b/i],
  [
    "Engineering",
    /\b(engineer|developer|programmer|\bsre\b|devops|architect|backend|frontend|full.?stack|mobile|ios|android|platform|infrastructure|security|\bqa\b)\b/i,
  ],
];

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
    title: dropEmployerSuffix(stripCompanyFromTitle(job.title, job.company, job.companySlug)),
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
    !/[a-z]/i.test(visible)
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

const FEED_URLS = {
  greenhouse: (slug) => `https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=true`,
  lever: (slug) => `https://api.lever.co/v0/postings/${slug}?mode=json`,
  ashby: (slug) => `https://api.ashbyhq.com/posting-api/job-board/${slug}?includeCompensation=true`,
};
export const FEED_SOURCES = Object.keys(FEED_URLS);

// One reader per feed, all returning the same fields. `text` is a function so
// only the postings we keep pay for turning a description into text.
const FEED_READERS = {
  greenhouse: (job) => ({
    id: job.id,
    title: job.title,
    location: job.location?.name,
    remote: /\bremote\b/i.test(`${job.location?.name} ${job.title}`),
    publishedDate: job.first_published,
    // The HTML arrives entity-encoded: one pass decodes it, one strips the tags.
    text: () => textFromHtml(textFromHtml(job.content)),
  }),
  lever: (job) => ({
    id: job.id,
    title: job.text,
    location: job.categories?.location,
    remote: job.workplaceType === "remote",
    employmentType: job.categories?.commitment,
    publishedDate: job.createdAt,
    text: () => job.descriptionPlain,
  }),
  ashby: (job) => ({
    id: job.id,
    title: job.title,
    location: job.location,
    // isRemote is also true on some hybrid roles, so workplaceType decides.
    remote: job.isListed !== false && (job.workplaceType ? job.workplaceType === "Remote" : job.isRemote === true),
    employmentType: job.employmentType,
    salary: job.compensation?.scrapeableCompensationSalarySummary,
    publishedDate: job.publishedAt,
    text: () => job.descriptionPlain,
  }),
};

/** Turns one company's feed into pool rows: remote, recent, in a named category. */
export function rowsFromFeed({ source, companySlug }, payload) {
  const postings = Array.isArray(payload) ? payload : (payload?.jobs ?? []);
  const rows = [];
  for (const posting of postings) {
    const job = FEED_READERS[source](posting);
    if (!job.remote || categorise(job.title) === "Other") continue;
    // Built from the slug and id: a Greenhouse feed links to the employer's own
    // site, which has no company slug to read.
    const base = boardUrl(source, companySlug);
    const row = parseAtsResult({
      url: source === "greenhouse" ? `${base}/jobs/${job.id}` : `${base}/${job.id}`,
      title: job.title,
      publishedDate: job.publishedDate,
    });
    if (!row) continue;
    rows.push({ row, job });
  }
  return rows
    .sort((a, b) => (b.row.postedAt?.getTime() ?? 0) - (a.row.postedAt?.getTime() ?? 0))
    .slice(0, MAX_PER_COMPANY)
    .map(({ row, job }) => {
      const text = String(job.text() ?? "").replace(/\s+/g, " ").trim();
      return {
        ...row,
        remote: true,
        location: job.location?.trim() || null,
        salary: job.salary || null,
        employmentType: normaliseEmploymentType(job.employmentType),
        snippet: text.slice(0, SNIPPET_CHARS),
        _text: text.slice(0, 1200),
      };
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

async function fetchFeed(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`feed ${res.status}`);
  return readJsonCapped(res);
}

async function fetchBoard({ source, companySlug }) {
  const url = FEED_URLS[source](encodeURIComponent(companySlug));
  let payload = await fetchFeed(url);
  // The biggest Greenhouse boards still fit without their descriptions.
  if (!payload && source === "greenhouse") payload = await fetchFeed(url.replace("?content=true", ""));
  if (!payload) throw new Error("feed too large");
  return payload;
}

/** Every known board with a feed, once: the content lists plus `extra`. */
export function knownBoards(extra = []) {
  const listed = [...ATS_COMPANIES, ...REMOTE_COMPANIES].map((c) => parseBoardUrl(c.evidenceUrl));
  const boards = new Map();
  for (const board of [...listed, ...extra]) {
    if (!board?.companySlug || !FEED_URLS[board.source]) continue;
    boards.set(`${board.source}:${board.companySlug.toLowerCase()}`, board);
  }
  return [...boards.values()];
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
  if (!process.env.GROQ_API_KEY || jobs.length === 0) return [];

  const batches = [];
  for (let i = 0; i < jobs.length; i += ENRICH_BATCH) {
    batches.push(jobs.slice(i, i + ENRICH_BATCH));
  }

  const errors = [];
  for (let i = 0; i < batches.length; i += ENRICH_CONCURRENCY) {
    const wave = batches.slice(i, i + ENRICH_CONCURRENCY);
    const settled = await Promise.allSettled(wave.map((b) => enrichBatch(b)));
    settled.forEach((r, n) => {
      if (r.status === "rejected") {
        errors.push(`enrich batch ${i + n}: ${r.reason?.message ?? r.reason}`);
      }
    });
  }
  return errors;
}

// A job posted on the employer's own site and mirrored on its ATS is one job
// with two URLs, and the unique index on `url` cannot see that. Key on company
// plus the company-stripped title instead, so "Senior Engineer at Cohere" and
// "Senior Engineer" collapse. The ATS row wins: its company comes from a URL
// slug and its logo from a known CDN, both firmer than a domain guess.
export function dedupeAcrossSources(jobs) {
  const byKey = new Map();
  for (const job of jobs ?? []) {
    const stripped = dropEmployerSuffix(
      stripCompanyFromTitle(job.title, job.company, job.companySlug)
    );
    const key = `${String(job.company).toLowerCase()}|${(stripped || job.title).toLowerCase()}`;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, job);
      continue;
    }
    if (existing.source === "company" && job.source !== "company") byKey.set(key, job);
  }
  return [...byKey.values()];
}

/** This run's slice of the boards. Sorted, so runs do not overlap. */
export function boardsForRun(boards, now = Date.now()) {
  const sorted = [...boards].sort((a, b) =>
    `${a.source}:${a.companySlug}`.localeCompare(`${b.source}:${b.companySlug}`)
  );
  const slices = Math.max(1, Math.ceil(sorted.length / BOARDS_PER_RUN));
  const slice = Math.floor(now / RUN_MS) % slices;
  // Every nth board rather than a block, so each run mixes all three sources.
  return sorted.filter((_, i) => i % slices === slice);
}

// `boards` adds employers beyond the content lists, as { source, companySlug }.
// ponytail: known employers only, so nobody new is discovered here. Add a
// company to content/remote-companies.js to widen the crawl.
// `findKnown` takes URLs and resolves to the ones already stored. Those rows
// skip the model and the logo fetch: both ran when the row was first seen, and
// repeating them every crawl used up the Groq limit that users share.
export async function crawlJobs({ boards = [], now = Date.now(), findKnown = async () => [] } = {}) {
  const errors = [];
  const byUrl = new Map();
  let seen = 0;

  await mapPool(boardsForRun(knownBoards(boards), now), FEED_CONCURRENCY, async (board) => {
    try {
      const rows = rowsFromFeed(board, await fetchBoard(board));
      seen += rows.length;
      for (const row of rows) byUrl.set(row.url, row);
    } catch (error) {
      errors.push(`${board.source}:${board.companySlug}: ${error?.message ?? error}`);
    }
  });

  let jobs = dedupeAcrossSources([...byUrl.values()]);
  const crossSourceDupes = byUrl.size - jobs.length;

  const known = new Set(await findKnown(jobs.map((j) => j.url)));
  const isNew = (j) => !known.has(j.url);

  errors.push(...(await enrichJobs(jobs.filter(isNew))));

  // Enrichment can surface a publication date the feed left out, so re-apply
  // the staleness cut now that more rows have a real date to judge.
  const before = jobs.length;
  jobs = jobs.filter(
    (j) => !j.postedAt || Date.now() - j.postedAt.getTime() <= MAX_AGE_DAYS * 864e5
  );
  const staleAfterEnrich = before - jobs.length;

  const logos = await fillMissingLogos(jobs.filter(isNew));

  for (const j of jobs) delete j._text;

  return {
    jobs,
    seen,
    known: known.size,
    skipped: seen - jobs.length,
    crossSourceDupes,
    staleAfterEnrich,
    logos,
    errors,
  };
}
