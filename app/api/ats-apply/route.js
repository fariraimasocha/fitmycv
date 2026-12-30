import { auth } from "@/lib/auth";
import { requirePremium } from "@/lib/paywall";
import { parseTailorResponse } from "@/utils/tailor-parser";
import { cvToText } from "@/lib/ats/rules";
import { lockFacts, pointsOf } from "@/lib/cv-facts";
import { keepClaimedSkills } from "@/lib/skill-guard";
import { mapCertifications, mapReferences } from "@/utils/resume-parser";
import { chat, MODEL_SMART } from "@/lib/groq";

const SYSTEM_PROMPT = `You edit an already tailored CV to apply ONE specific ATS recommendation. You are not rewriting the CV from scratch.

Return ONLY valid JSON with this exact structure:
{
  "cv": {
    "basics": { "label": "...", "summary": "..." },
    "work": [{ "id": 0, "highlights": [{ "from": 0, "text": "..." }] }],
    "skills": [{ "name": "Category", "keywords": ["skill1"] }]
  },
  "changes": ["Plain sentence naming what you changed and where"]
}

Rules:
- Return only what you changed. Leave out "basics", "work" or "skills" when you did not touch it, and leave out every work entry you did not touch.
- "id" is the id of the work entry in the current CV. For an entry you changed, return ALL of its highlights, with the untouched ones exactly as they were. "from" is the number of the current highlight each one comes from. Never add a highlight that has no current one behind it: it is deleted.
- If you change skills, return the complete skills list.
- Change only what the recommendation asks for. Touch as few fields as possible.
- Never invent employers, projects, dates, numbers, skills, or experience the candidate does not already have. If the recommendation asks for experience that is not in the CV, reframe the closest genuine experience in the job's vocabulary instead, and say so in "changes".
- Never change names, dates, employers, job titles, or institutions.
- Preserve every real number already in the CV.
- Highlights stay single plain sentences with no leading bullets or dashes.
- If the recommendation is about page count or length, cut the weakest, least job-relevant highlights rather than shortening every line.
- If the recommendation cannot be applied honestly, return an empty "cv" object and explain why in "changes".
- List every edit in "changes", one short sentence each.`;

export async function POST(request) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const paywallResponse = requirePremium(session);
  if (paywallResponse) return paywallResponse;

  try {
    const { tailoredCV, jobData, recommendation } = await request.json();

    if (!tailoredCV || !jobData || !recommendation) {
      return Response.json(
        { error: "Tailor a CV for this job first, then try again." },
        { status: 400 },
      );
    }

    const userMessage = `## Current tailored CV
${JSON.stringify({
  ...tailoredCV,
  work: (tailoredCV.work || []).map(({ description, ...role }, id) => ({
    id,
    ...role,
    highlights: pointsOf(description).map((text, from) => ({ from, text })),
  })),
})}

## Target Job
Title: ${jobData.title || ""}
Company: ${jobData.company || ""}

Requirements:
${(jobData.requirements || []).map((r) => `- ${r}`).join("\n")}

Responsibilities:
${(jobData.responsibilities || []).map((r) => `- ${r}`).join("\n")}

## Recommendation to apply
${recommendation}

Apply this one recommendation and return only what you changed.`;

    const completion = await chat({
      model: MODEL_SMART,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userMessage },
      ],
      response_format: { type: "json_object" },
      temperature: 0.2,
      max_tokens: 8192,
    });

    const responseText = completion.choices[0]?.message?.content;
    if (!responseText) {
      return Response.json({ error: "Couldn't apply this fix. Try again." }, { status: 500 });
    }

    const parsed = parseTailorResponse(responseText);
    // Facts and every role the model left out come from the CV as it stands.
    const updatedCV = lockFacts(parsed.tailoredCV, tailoredCV, jobData);
    updatedCV.skills = keepClaimedSkills(updatedCV.skills, tailoredCV).skills;
    // The model never sees these as editable, so carry them over untouched.
    updatedCV.certifications = mapCertifications(tailoredCV);
    updatedCV.references = mapReferences(tailoredCV);

    let changes = [];
    try {
      const raw = JSON.parse(responseText);
      changes = Array.isArray(raw.changes) ? raw.changes.map(String) : [];
    } catch {
      changes = [];
    }

    return Response.json({ data: { tailoredCV: updatedCV, changes, changed: cvToText(updatedCV) !== cvToText(tailoredCV) } });
  } catch (error) {
    console.error("ATS apply error:", error);
    return Response.json({ error: "Couldn't apply this fix. Try again." }, { status: 500 });
  }
}
