// Asks the employer's own job board whether a posting is still open. Works for
// links on Greenhouse, Lever and Ashby, whose public feeds need no key.
//
// ponytail: one question, asked now. A repost count needs the board's history
// and nobody publishes that, so this stores nothing and counts nothing. To get
// one, keep a dated row per posting from the job crawl and compare.
import { parseAtsUrl, readJsonCapped } from "./job-crawler.js";

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const FEEDS = {
  greenhouse: { id: (parts) => parts[2], valid: /^\d+$/, url: (slug, id) => `https://boards-api.greenhouse.io/v1/boards/${slug}/jobs/${id}` },
  lever: { id: (parts) => parts[1], valid: UUID, url: (slug, id) => `https://api.lever.co/v0/postings/${slug}/${id}` },
  // Ashby has no feed for one job, so the whole board is read.
  ashby: { id: (parts) => parts[1], valid: UUID, url: (slug) => `https://api.ashbyhq.com/posting-api/job-board/${slug}` },
};

/** The feed to ask about this job link, or null when the link is not one we can check. */
export function boardRequest(rawUrl) {
  const parsed = parseAtsUrl(rawUrl);
  const feed = FEEDS[parsed?.source];
  if (!feed) return null;
  const jobId = feed.id(new URL(parsed.url).pathname.split("/").filter(Boolean)) ?? "";
  if (!feed.valid.test(jobId)) return null;
  return { source: parsed.source, jobId, feedUrl: feed.url(encodeURIComponent(parsed.companySlug), jobId) };
}

const isoDate = (value) => {
  const time = typeof value === "number" ? value : Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
};

/**
 * What the feed's reply means:
 *   listed: the board shows the job. `firstPublished` is set when the feed gives it.
 *   gone: Greenhouse or Lever says there is no such job.
 *   unlisted: the Ashby board is there but does not show the job. Ashby jobs
 *     can be open by link only, so this is weaker than gone.
 *   unknown: anything else. Never a warning.
 */
export function readBoardReply({ source, jobId }, httpStatus, payload) {
  const reply = (status, firstPublished = null) => ({ status, source, firstPublished });
  if (source === "ashby") {
    if (httpStatus !== 200 || !Array.isArray(payload?.jobs)) return reply("unknown");
    const job = payload.jobs.find((j) => j.id === jobId);
    return job ? reply("listed", isoDate(job.publishedAt)) : reply("unlisted");
  }
  if (httpStatus === 404) return reply("gone");
  if (httpStatus !== 200 || !payload) return reply("unknown");
  return reply("listed", isoDate(source === "greenhouse" ? payload.first_published : payload.createdAt));
}

/** Never throws: a board that is slow or down is just unknown. */
export async function checkBoard(rawUrl) {
  const request = boardRequest(rawUrl);
  if (!request) return { status: "unknown", source: null, firstPublished: null };
  try {
    const res = await fetch(request.feedUrl, { signal: AbortSignal.timeout(8_000) });
    return readBoardReply(request, res.status, res.ok ? await readJsonCapped(res) : null);
  } catch {
    return { status: "unknown", source: request.source, firstPublished: null };
  }
}
