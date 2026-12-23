// The one Firecrawl client: read a page, or search the web. The free plan is
// 1,000 credits a month and 10 requests a minute, shared by every caller. A
// page costs 1 credit and a search 2 per 10 results, plus 1 per result scraped.
//
// No "@/" imports: the check scripts run this file under plain node.

const API = "https://api.firecrawl.dev/v2/";
const RETRY_AFTER_MS = 3000;

/** POSTs to Firecrawl. Returns the parsed reply, or null on any failure. */
async function firecrawl(endpoint, body, timeoutMs) {
  if (!process.env.FIRECRAWL_API_KEY) {
    console.error("Firecrawl error: FIRECRAWL_API_KEY is not set");
    return null;
  }
  const request = () =>
    fetch(`${API}${endpoint}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.FIRECRAWL_API_KEY}`,
      },
      // Firecrawl gives up just before we do, so a slow page returns its error.
      body: JSON.stringify({ ...body, timeout: timeoutMs - 2000 }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  try {
    let res = await request();
    // ponytail: one short retry. A queue is the upgrade if Autopilot runs start
    // hitting the per-minute limit for longer than this.
    if (res.status === 429) {
      await new Promise((resolve) => setTimeout(resolve, RETRY_AFTER_MS));
      res = await request();
    }
    if (!res.ok) {
      const detail = (await res.text().catch(() => "")).slice(0, 200);
      console.error(`Firecrawl ${endpoint} ${res.status}${res.status === 402 ? " (out of credits)" : ""}:`, detail);
      return null;
    }
    const json = await res.json();
    return json?.success === false ? null : json;
  } catch (error) {
    console.error(`Firecrawl ${endpoint} error:`, error);
    return null;
  }
}

/** Markdown without images or link targets. Email addresses in links are kept. */
export function cleanMarkdown(markdown) {
  return String(markdown ?? "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\(mailto:([^)?\s]+)[^)]*\)/gi, (_, label, email) =>
      label.includes(email) ? label : `${label} ${email}`.trim()
    )
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^[ \t]*[-*]?[ \t]*$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// A closed posting comes back as a success with the site's own 404 inside.
function pageFrom(doc, maxChars) {
  if (!doc || doc.metadata?.statusCode >= 400) return null;
  return {
    url: doc.metadata?.sourceURL || doc.url || "",
    title: doc.metadata?.title || doc.title || "",
    text: cleanMarkdown(doc.markdown).slice(0, maxChars),
  };
}

/** Reads one page as { url, title, text }, or null when it can't be read. */
export async function scrapePage(url, { maxChars = 15000 } = {}) {
  const reply = await firecrawl(
    "scrape",
    { url, formats: ["markdown"], onlyMainContent: true, maxAge: 3600_000 },
    20_000
  );
  return pageFrom(reply?.data, maxChars);
}

/**
 * Web search. Returns [{ url, title, snippet, text }], or null when the search
 * itself failed. `text` is only filled with `scrape`, at 1 credit per result.
 */
export async function searchWeb(query, { limit = 10, scrape = false, maxChars = 5000, excludeDomains } = {}) {
  const reply = await firecrawl(
    "search",
    {
      query,
      limit,
      ...(excludeDomains ? { excludeDomains } : {}),
      ...(scrape ? { scrapeOptions: { formats: ["markdown"], onlyMainContent: true } } : {}),
    },
    scrape ? 45_000 : 20_000
  );
  if (!reply) return null;
  return (reply.data?.web ?? []).map((row) => ({
    url: row.url ?? "",
    title: row.title ?? "",
    snippet: row.description ?? "",
    text: scrape ? (pageFrom(row, maxChars)?.text ?? "") : "",
  }));
}

/** News from the last `days` days as [{ url, title, snippet, date }], or null. */
export async function searchNews(query, { limit = 5, days = 90 } = {}) {
  const from = new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);
  const to = new Date().toISOString().slice(0, 10);
  const reply = await firecrawl("search", { query, limit, sources: ["news"], date: { from, to } }, 20_000);
  if (!reply) return null;
  return (reply.data?.news ?? []).map((row) => ({
    url: row.url ?? "",
    title: row.title ?? "",
    snippet: row.snippet ?? "",
    date: newsDate(row.date),
  }));
}

const UNIT_DAYS = { minute: 0, hour: 0, day: 1, week: 7, month: 30, year: 365 };

/** "4 weeks ago" or "Nov 24, 2026" as YYYY-MM-DD, or null when unclear. */
export function newsDate(raw, now = Date.now()) {
  const text = String(raw ?? "").trim();
  const ago = /^(\d+)\s+(minute|hour|day|week|month|year)s?\s+ago$/i.exec(text);
  const time = ago
    ? now - Number(ago[1]) * UNIT_DAYS[ago[2].toLowerCase()] * 864e5
    : /\d{4}/.test(text)
      ? Date.parse(text)
      : NaN;
  return Number.isNaN(time) ? null : new Date(time).toISOString().slice(0, 10);
}
