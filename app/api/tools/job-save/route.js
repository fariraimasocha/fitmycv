import { toUrl } from "@/lib/ats-detect";
import { checkBoard } from "@/lib/job-board-check";
import { JobPageError, scrapeJobPage } from "@/lib/job-extract";
import { isRateLimited } from "@/lib/rate-limit";

// Public on purpose: the free job posting saver runs signed out. Every call
// costs a Firecrawl credit, so the Workers rate limit binding (JOB_SAVE_LIMITER in
// wrangler.jsonc) caps it per IP across every isolate. No model call: saving a
// posting means keeping its text as written. The employer's own board is asked
// at the same time whether the job is still open, for the ghost job checker.
// ponytail: add model cleanup only if people complain the saved text is noisy.

const MAX_URL_CHARS = 2000;

// Same rule as the form: http or https, and a host with a dot in it. A typed
// word like "hello" must not cost a credit.
function validUrl(value) {
  if (typeof value !== "string" || value.length > MAX_URL_CHARS) return null;
  return toUrl(value)?.href ?? null;
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const url = validUrl(body?.url);
  if (!url) {
    return Response.json(
      { error: "Paste the full job link, starting with https://." },
      { status: 400 }
    );
  }

  if (await isRateLimited("JOB_SAVE_LIMITER", request.headers.get("cf-connecting-ip") || "unknown")) {
    return Response.json(
      { error: "You saved a lot of postings in a short time. Wait a minute and try again." },
      { status: 429 }
    );
  }

  // Started first so it runs beside the scrape. It never rejects.
  const boardCheck = checkBoard(url);
  try {
    const page = await scrapeJobPage(url);
    // The scraper returns markdown. Drop heading and bold marks so the PDF reads as text.
    const text = page.text.replace(/^#{1,6}\s+/gm, "").replace(/\*\*/g, "");
    return Response.json({ url: page.url, text, board: await boardCheck });
  } catch (error) {
    // The scraper's own message asks for a pasted description, and this tool
    // has no paste box.
    if (error instanceof JobPageError) {
      if ((await boardCheck).status === "gone") {
        return Response.json(
          { error: "The employer's job board no longer lists this job. It has most likely closed." },
          { status: 422 }
        );
      }
      return Response.json(
        { error: "We couldn't read that posting. It may have closed, or the site may block us. Open it in your browser and use Print, then Save as PDF." },
        { status: 422 }
      );
    }
    console.error("Job save error:", error);
    return Response.json(
      { error: "We couldn't open that posting. Try again, or open the page and save it from your browser." },
      { status: 500 }
    );
  }
}
