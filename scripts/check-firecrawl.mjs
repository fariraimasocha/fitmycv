// npm run check:firecrawl
// Offline: fetch is stubbed, so this spends no credits.
import assert from "node:assert/strict";
import { cleanMarkdown, newsDate, scrapePage, searchNews, searchWeb } from "../lib/firecrawl.js";
import { isCompanyAddress } from "../lib/company-contact.js";
import { scrapeJobPage } from "../lib/job-extract.js";

process.env.FIRECRAWL_API_KEY = "test";
console.error = () => {};
console.log = () => {};
const realSetTimeout = globalThis.setTimeout;
globalThis.setTimeout = (fn, _ms, ...args) => realSetTimeout(fn, 0, ...args);

let calls = 0;
const stub = (...replies) => {
  calls = 0;
  globalThis.fetch = async () => {
    const [status, body] = replies[Math.min(calls++, replies.length - 1)];
    return new Response(JSON.stringify(body), { status });
  };
};
const page = (markdown, statusCode = 200) => ({
  success: true,
  data: { markdown, metadata: { statusCode, sourceURL: "https://a.co/1", title: "T" } },
});
const posting = "Staff Engineer. Requirements: five years of experience with Go and Postgres.";

// --- markdown ---
assert.equal(cleanMarkdown("![logo](https://x/y.png)\n\nHi [there](https://x)"), "Hi there");
assert.equal(cleanMarkdown("[Email us](mailto:jobs@a.co?subject=Hi)"), "Email us jobs@a.co");
assert.equal(cleanMarkdown("[jobs@a.co](mailto:jobs@a.co)"), "jobs@a.co");
assert.equal(cleanMarkdown("- Go\n- Rust"), "- Go\n- Rust");
assert.equal(cleanMarkdown(null), "");

// --- pages ---
stub([200, page(posting)]);
assert.deepEqual(await scrapePage("https://a.co/1"), { url: "https://a.co/1", title: "T", text: posting });
assert.deepEqual(await scrapeJobPage("https://a.co/1"), { url: "https://a.co/1", text: posting });
stub([200, page("Sorry, this job has closed.", 404)]);
assert.equal(await scrapePage("https://a.co/1"), null, "a 404 inside a success is not a page");
await assert.rejects(scrapeJobPage("https://a.co/1"), { stage: "crawl" });
stub([200, page("Sign in to continue to the careers portal and view this job posting.")]);
await assert.rejects(scrapeJobPage("https://a.co/1"), { stage: "empty" }, "login wall");
stub([402, { error: "Payment required" }]);
assert.equal(await scrapePage("https://a.co/1"), null);
assert.equal(calls, 1, "out of credits is not retried");
stub([429, {}], [200, page(posting)]);
assert.equal((await scrapePage("https://a.co/1"))?.text, posting, "rate limit retried once");
stub([429, {}]);
assert.equal(await scrapePage("https://a.co/1"), null);
assert.equal(calls, 2, "only one retry");

// --- search ---
stub([200, { success: true, data: { web: [{ url: "https://a.co", title: "A", description: "d" }] } }]);
assert.deepEqual(await searchWeb("a"), [{ url: "https://a.co", title: "A", snippet: "d", text: "" }]);
stub([200, { success: true, data: {} }]);
assert.deepEqual(await searchNews("a"), [], "no results is not a failure");
stub([500, {}]);
assert.equal(await searchWeb("a"), null, "a failed search is null");

// --- contact addresses belong to the company ---
assert.ok(isCompanyAddress("jobs@paystack.com", "https://boards.greenhouse.io/x", "Paystack"));
assert.ok(isCompanyAddress("hiring@gmail.com", "https://careers.paystack.com/jobs", "Paystack Inc"));
assert.ok(!isCompanyAddress("support@scoutify.com", "https://scoutify.com/companies/paystack/", "Paystack"));

// --- news dates ---
const now = Date.parse("2026-12-23T12:00:00Z");
assert.equal(newsDate("4 weeks ago", now), "2026-11-25");
assert.equal(newsDate("3 hours ago", now), "2026-12-23");
assert.equal(newsDate("2026-11-24", now), "2026-11-24");
assert.equal(newsDate("Yesterday-ish", now), null);
assert.equal(newsDate(undefined, now), null);

process.stdout.write("All Firecrawl checks passed.\n");
