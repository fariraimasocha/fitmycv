import { auth } from "@/lib/auth";
import { requirePremium } from "@/lib/paywall";
import { parseCompanyResearchResponse } from "@/utils/company-research-parser";
import CompanyResearch from "@/models/CompanyResearch";
import { listCompanyResearch } from "@/lib/dashboard-data";
import { connectDB } from "@/utils/connect";
import { chat, MODEL_FAST } from "@/lib/groq";
import { searchNews, searchWeb } from "@/lib/firecrawl";

// These fill all three results with single employee reviews or a login wall.
const REVIEW_SITES = ["glassdoor.com", "indeed.com", "linkedin.com"];

const SYSTEM_PROMPT = `You are a company research analyst. Given web content about a company, extract and synthesize a structured 6-axis research brief for a job seeker preparing for an interview. Return ONLY valid JSON with no additional text.

Use this exact schema:
{
  "mission": "The company's mission or purpose in 1-2 sentences",
  "summary": "A concise 1-paragraph executive summary (3-5 sentences) covering what they do, who they serve, their market position, and culture — written from a job seeker's perspective",
  "teamSize": "Approximate team/employee count as a string, e.g. '~250 employees' or '1,001 to 5,000 (LinkedIn estimate)' or 'Unknown'",
  "fundingStage": "e.g. 'Series B ($40M raised)', 'Public (NYSE: XYZ)', 'Bootstrapped', or 'Unknown'",
  "cultureSignals": ["signal1", "signal2", "signal3"],
  "recentNews": [
    {
      "title": "Article headline",
      "url": "https://...",
      "publishedAt": "2026-01-15",
      "snippet": "One or two sentence summary of what this article covers"
    }
  ],
  "techStrategy": "2-3 sentences on the company's technology direction, key technical bets, and engineering approach — inferred from blog posts, tech talks, job listings, or press",
  "challenges": ["Key business or technical challenge the company faces", "Another challenge"],
  "competitors": [
    { "name": "Competitor Name", "differentiation": "How this company differs from the competitor" }
  ],
  "positioningTips": ["Actionable tip for the candidate, e.g. 'Mention your experience with distributed systems — they are scaling to handle 10M users'"]
}

Rules:
- "mission" should come from the company's own website copy if available
- "cultureSignals" should be 3-6 short phrases inferred from the content, e.g. "remote-first", "fast-paced startup", "strong engineering culture", "equity compensation", "unlimited PTO"
- "recentNews" should only include genuinely recent items; use an empty array if none are found in the provided content
- "teamSize" and "fundingStage" should say "Unknown" if not determinable from the content
- "techStrategy" should describe the company's tech stack, architecture direction, or engineering philosophy if inferable from content. Use empty string if unknown.
- "challenges" should list 2-4 business or technical challenges the company likely faces based on their industry, stage, and recent news. Be specific.
- "competitors" should list 2-4 key competitors with a brief differentiation note. Use empty array if not determinable.
- "positioningTips" should give 3-5 actionable, specific suggestions for how a candidate should frame their experience during an interview. Reference specific company challenges or initiatives.
- Return ONLY the JSON object, no markdown, no explanation`;

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const paywallResponse = requirePremium(session);
  if (paywallResponse) return paywallResponse;

  try {
    await connectDB();
    const briefs = await listCompanyResearch(session.user.id);

    return Response.json({ data: briefs });
  } catch (error) {
    console.error("Company research GET error:", error);
    return Response.json({ error: "Couldn't load the company research. Refresh the page." }, { status: 500 });
  }
}

export async function POST(request) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const paywallResponse = requirePremium(session);
  if (paywallResponse) return paywallResponse;

  try {
    const { companyName, jobTitle, jobUrl } = await request.json();

    if (!companyName || companyName.trim().length < 2) {
      return Response.json({ error: "Add a company name first." }, { status: 400 });
    }

    // News, about and competitive intel in parallel, about 12 credits. News uses
    // the search snippets: scraping news sites is slow and most of them block it.
    const name = companyName.trim();
    const [news, about, competitive] = await Promise.all([
      searchNews(`${name} company news funding product launch`),
      searchWeb(`${name} company mission culture values team size employees`, {
        limit: 3,
        scrape: true,
        excludeDomains: REVIEW_SITES,
      }),
      searchWeb(`${name} competitors technology stack engineering blog`, {
        limit: 3,
        scrape: true,
        maxChars: 3000,
        excludeDomains: REVIEW_SITES,
      }),
    ]);

    // Without any source the model would write the brief from memory.
    if (![news, about, competitive].some((rows) => rows?.length)) {
      return Response.json({ error: "Couldn't research this company. Try again." }, { status: 502 });
    }

    const newsBlock = (news ?? [])
      .map(
        (r, i) =>
          `[News ${i + 1}]\nTitle: ${r.title}\nURL: ${r.url}\nPublished: ${r.date ?? "unknown"}\n${r.snippet}`
      )
      .join("\n\n---\n\n");

    const pageBlock = (label, rows) =>
      (rows ?? [])
        .map((r, i) => `[${label} ${i + 1}]\nSource: ${r.url}\n${r.text || r.snippet}`)
        .join("\n\n---\n\n");
    const aboutBlock = pageBlock("About", about);
    const competitiveBlock = pageBlock("Competitive", competitive);

    const combinedContext = `COMPANY: ${companyName}\n\n== RECENT NEWS ==\n${newsBlock || "No recent news found."}\n\n== ABOUT / CULTURE / TEAM ==\n${aboutBlock || "No about information found."}\n\n== COMPETITIVE / TECHNOLOGY ==\n${competitiveBlock || "No competitive information found."}`;

    console.log(`[company-research] Context length: ${combinedContext.length} chars`);

    const completion = await chat({
      model: MODEL_FAST,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: combinedContext },
      ],
      temperature: 0.2,
      max_tokens: 3072,
    });

    const responseText = completion.choices[0]?.message?.content;
    if (!responseText) {
      return Response.json({ error: "Couldn't research this company. Try again." }, { status: 500 });
    }

    const parsed = parseCompanyResearchResponse(responseText);

    await connectDB();

    let brief;
    if (jobUrl && jobUrl.trim()) {
      // Upsert: refresh if same user+jobUrl exists
      brief = await CompanyResearch.findOneAndUpdate(
        { userId: session.user.id, jobUrl: jobUrl.trim() },
        {
          $set: {
            companyName: companyName.trim(),
            jobTitle: jobTitle || "",
            jobUrl: jobUrl.trim(),
            ...parsed,
          },
        },
        { new: true, upsert: true, runValidators: true }
      ).lean();
    } else {
      // No jobUrl: always create new
      brief = await CompanyResearch.create({
        userId: session.user.id,
        companyName: companyName.trim(),
        jobTitle: jobTitle || "",
        jobUrl: "",
        ...parsed,
      });
      brief = brief.toObject();
    }

    return Response.json({ data: brief }, { status: 201 });
  } catch (error) {
    console.error("Company research POST error:", error);
    return Response.json({ error: "Couldn't research this company. Try again." }, { status: 500 });
  }
}
