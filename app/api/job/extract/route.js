import { auth } from "@/lib/auth";
import { JobPageError, scrapeJobPage } from "@/lib/job-extract";
import { parseJobText } from "@/lib/job-parse";
import { groqRateLimited, tooManyRequests } from "@/lib/rate-limit";

// Same cap as the scraper, so a pasted posting and a crawled one cost the same.
const MIN_PASTED_CHARS = 150;
const MAX_PASTED_CHARS = 15000;

export async function POST(request) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (await groqRateLimited(session.user.id)) return tooManyRequests();

  try {
    const { url, text } = await request.json();
    const pasted = typeof text === "string" ? text.trim() : "";

    if (!pasted && (!url || typeof url !== "string")) {
      return Response.json({ error: "Add a job link or paste the job description." }, { status: 400 });
    }

    // Step 1: Use the pasted description, or scrape the page (URL
    // normalizing, Exa crawl, search fallback).
    let finalText;
    if (pasted) {
      if (pasted.length < MIN_PASTED_CHARS) {
        return Response.json(
          { error: "Paste the full job description, not just a few lines." },
          { status: 400 }
        );
      }
      finalText = pasted.slice(0, MAX_PASTED_CHARS);
    } else {
      try {
        ({ text: finalText } = await scrapeJobPage(url));
      } catch (error) {
        if (error instanceof JobPageError) {
          return Response.json({ error: error.message, stage: error.stage }, { status: 422 });
        }
        throw error;
      }
    }

    // Step 2: Parse with Groq
    const parsed = await parseJobText(finalText);

    return Response.json({ data: parsed });
  } catch (error) {
    console.error("Job extraction error:", error);
    return Response.json(
      { error: "Couldn't read that job listing. Paste the job description instead." },
      { status: 500 }
    );
  }
}
