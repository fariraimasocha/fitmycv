// Self check for content/remote-companies.js.
// Run: npm run check:remote-companies        offline assertions on the stored data
//      npm run check:remote-companies -- --fetch
// follows every careers link once and writes the detected ATS for each company
// to .context/remote-companies-verified.json, which is how the list is refreshed.
// The report is not written back into the content file on purpose: a person
// reads it and edits the file.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";

import { detectAts } from "../lib/ats-detect.js";
import { parseBoardUrl } from "../lib/job-crawler.js";
import { REMOTE_COMPANIES } from "../content/remote-companies.js";

const slugs = new Set();
for (const company of REMOTE_COMPANIES) {
  assert.ok(company.slug && company.name && company.careersUrl, `${company.slug}: missing fields`);
  assert.ok(!slugs.has(company.slug), `duplicate slug ${company.slug}`);
  slugs.add(company.slug);
  // A stored ATS has to be backed by the link that showed it, the same rule
  // content/ats-companies.js follows.
  if (company.ats) {
    assert.equal(detectAts(company.evidenceUrl)?.id, company.ats, `${company.slug}: ${company.evidenceUrl}`);
    const board = parseBoardUrl(company.evidenceUrl);
    assert.equal(board?.source, company.ats, `${company.slug}: board source`);
    assert.equal(board?.companySlug, company.companySlug, `${company.slug}: board slug`);
  }
}

const verified = REMOTE_COMPANIES.filter((c) => c.ats).length;
console.log(`remote-companies: ok (${REMOTE_COMPANIES.length} companies, ${verified} on a known ATS)`);

if (!process.argv.includes("--fetch")) process.exit(0);

// Live pass. The final URL after redirects is the evidence: a company careers
// page that hands off to Greenhouse ends up on greenhouse.io.
async function check(company) {
  try {
    const res = await fetch(company.careersUrl, {
      redirect: "follow",
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; FitMyCV/1.0; +https://www.fitmycv.com)",
        Accept: "text/html",
      },
      signal: AbortSignal.timeout(15000),
    });
    await res.body?.cancel();
    const finalUrl = res.url || company.careersUrl;
    const board = parseBoardUrl(finalUrl);
    return {
      slug: company.slug,
      name: company.name,
      status: res.status,
      finalUrl,
      ats: detectAts(finalUrl)?.id ?? null,
      companySlug: board?.companySlug ?? null,
    };
  } catch (error) {
    return { slug: company.slug, name: company.name, error: String(error?.message ?? error) };
  }
}

const queue = [...REMOTE_COMPANIES];
const results = [];
async function worker() {
  while (queue.length) {
    const company = queue.shift();
    results.push(await check(company));
  }
}
await Promise.all(Array.from({ length: 8 }, worker));
results.sort((a, b) => a.slug.localeCompare(b.slug));

mkdirSync(".context", { recursive: true });
writeFileSync(".context/remote-companies-verified.json", JSON.stringify(results, null, 2));
const found = results.filter((r) => r.ats).length;
console.log(`fetched ${results.length} links, ${found} answered on a known ATS. Report: .context/remote-companies-verified.json`);
