import { scrapePage, searchWeb } from "./firecrawl.js";
import { findApplicationEmail, normalizeCompany } from "./autopilot-rules.js";

// The last resort for an application address: one search for the company's
// career or contact pages, then a read of the best few, up to 5 credits. Only
// used when a posting has no address and only in email mode, so the extra spend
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

/**
 * The page or the address belongs to the company. Directories name the company
 * too, but the address on them is their own support inbox.
 */
export function isCompanyAddress(email, pageUrl, name) {
  const tokens = normalizeCompany(name)
    .split(" ")
    .filter((token) => token.length >= 3);
  let host = "";
  try {
    host = new URL(pageUrl).hostname.toLowerCase();
  } catch {}
  const domain = String(email ?? "").split("@")[1]?.toLowerCase() ?? "";
  return tokens.some((token) => host.includes(token) || domain.includes(token));
}

/** The best application address found on the company's own pages, or null. */
export async function findCompanyApplicationEmail({ company } = {}) {
  const name = String(company ?? "").trim();
  if (!name) return null;

  const results = await searchWeb(`"${name.replaceAll('"', "")}" careers contact email`, { limit: 6 });
  if (!results) return null;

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

  const pages = (
    await Promise.all(urls.map((url) => scrapePage(url, { maxChars: PAGE_CHARS })))
  ).filter(Boolean);
  let best = null;
  for (const page of pages) {
    // A search for an unknown name returns unrelated pages. Never take an
    // address from a page that does not name the company.
    if (!mentionsCompany(page, name)) continue;
    const candidate = findApplicationEmail(page.text ?? "");
    if (!candidate || !isCompanyAddress(candidate.email, page.url, name)) continue;
    if (!best || candidate.score > best.score) {
      best = { ...candidate, sourceUrl: page.url ?? "" };
    }
  }
  return best;
}
