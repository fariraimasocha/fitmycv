import { exaRequest } from "./job-extract.js";
import { findApplicationEmail, normalizeCompany } from "./autopilot-rules.js";

// The last resort for an application address: one Exa search for the company's
// career or contact pages, then one contents call on the best few. Only used
// when a posting has no address and only in email mode, so the extra spend
// stays tied to jobs that can actually be emailed.
const MAX_PAGES = 3;
const PAGE_CHARS = 6000;

// Social posts and job boards mention a company by name but are not its
// careers page, so they are not read for an application address.
const NOT_COMPANY_PAGE =
  /(^|\.)(threads\.com|linkedin\.com|twitter\.com|x\.com|facebook\.com|instagram\.com|reddit\.com|tiktok\.com|youtube\.com|glassdoor\.com|indeed\.com|ziprecruiter\.com)$/i;

function contactRank(url) {
  try {
    const { hostname, pathname } = new URL(url);
    const value = `${hostname}${pathname}`.toLowerCase();
    if (/careers?|jobs?|hiring|work-with-us|join-us/.test(value)) return 3;
    if (/contact|about|company|team/.test(value)) return 2;
    return 1;
  } catch {
    return 0;
  }
}

/** The page is about this company, not just a search hit for its name. */
function mentionsCompany(page, name) {
  const tokens = normalizeCompany(name)
    .split(" ")
    .filter((token) => token.length >= 3);
  if (tokens.length === 0) return false;
  const haystack = `${page.url ?? ""}\n${page.title ?? ""}\n${String(page.text ?? "").slice(0, 4000)}`.toLowerCase();
  return tokens.every((token) => haystack.includes(token));
}

/** The best application address found on the company's own pages, or null. */
export async function findCompanyApplicationEmail({ company } = {}) {
  const name = String(company ?? "").trim();
  if (!name || !process.env.EXA_API_KEY) return null;

  const searchRes = await exaRequest("search", {
    query: `${name} careers contact email apply`,
    numResults: 6,
  }).catch((error) => {
    console.error("Company contact search error:", error);
    return null;
  });
  if (!searchRes?.ok) return null;

  const results = (await searchRes.json()).results ?? [];
  const urls = [...new Set(results.map((row) => row.url).filter(Boolean))]
    .filter((url) => {
      try {
        return !NOT_COMPANY_PAGE.test(new URL(url).hostname);
      } catch {
        return false;
      }
    })
    .map((url) => ({ url, rank: contactRank(url) }))
    .sort((a, b) => b.rank - a.rank)
    .slice(0, MAX_PAGES)
    .map((row) => row.url);
  if (urls.length === 0) return null;

  const contentsRes = await exaRequest("contents", {
    urls,
    text: { maxCharacters: PAGE_CHARS, includeHtmlTags: false },
  }).catch((error) => {
    console.error("Company contact contents error:", error);
    return null;
  });
  if (!contentsRes?.ok) return null;

  const pages = (await contentsRes.json()).results ?? [];
  let best = null;
  for (const page of pages) {
    // A semantic search for an unknown name returns unrelated pages. Never
    // take an address from a page that does not name the company.
    if (!mentionsCompany(page, name)) continue;
    const candidate = findApplicationEmail(page.text ?? "");
    if (candidate && (!best || candidate.score > best.score)) {
      best = { ...candidate, sourceUrl: page.url ?? "" };
    }
  }
  return best;
}
