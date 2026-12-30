import { auth } from "@/lib/auth";
import { sanitizeExtractedText } from "@/utils/pdf-parser";
import { parseResumeFromResponse } from "@/utils/resume-parser";
import { chat, MODEL_FAST, MODEL_SMART } from "@/lib/groq";
import { checkDates, dateProblems } from "@/lib/cv-facts";
import { groqRateLimited, tooManyRequests } from "@/lib/rate-limit";

const MIN_TEXT_LENGTH = 100;
const MAX_TEXT_LENGTH = 50_000;

const SYSTEM_PROMPT = `You are a resume parser. Given the raw text of a resume, parse it into a structured JSON Resume format. Return ONLY valid JSON with no additional text.

Use this exact schema:
{
  "basics": {
    "name": "",
    "label": "",
    "email": "",
    "phone": "",
    "summary": "",
    "location": "",
    "profiles": [{ "network": "", "url": "" }]
  },
  "work": [{
    "company": "",
    "position": "",
    "location": "",
    "startDate": "",
    "endDate": "",
    "highlights": []
  }],
  "education": [{
    "institution": "",
    "studyType": "",
    "area": "",
    "startDate": "",
    "endDate": ""
  }],
  "certifications": [{
    "name": "",
    "issuer": "",
    "date": ""
  }],
  "references": [{
    "name": "",
    "title": "",
    "company": "",
    "email": "",
    "phone": ""
  }],
  "skills": [{
    "name": "",
    "keywords": []
  }]
}

Rules:
- Extract ALL information from the resume text
- For dates, use "YYYY-MM" format when possible, or keep the original format
- Every role has its own dates. Copy the dates printed with that role, and never carry one role's dates over to another
- If the text lists all the dates together, away from the roles, match them up in order: first role, first dates
- When a role is current ("Present", "Current", "to date"), "endDate" is "Present". Never leave it empty
- If a role shows no dates, use empty strings. Never guess a date
- "label" is the person's job title or professional headline
- "highlights" should be an array of bullet points / achievements for each role
- Group skills by category (e.g. "Programming Languages", "Frameworks", "Tools")
- "certifications" holds certifications, licences and professional courses, not degrees. Use [] if the CV lists none
- "references" holds only referees the CV actually names. "References available on request" or no referees means []
- Never invent a certification or a referee
- If a field is not found, use an empty string
- Return ONLY the JSON object, no markdown, no explanation`;

export async function POST(request) {
  const session = await auth();
  if (!session?.user?.id) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (await groqRateLimited(session.user.id)) return tooManyRequests();

  try {
    // The browser reads the PDF (utils/upload-resume.js), so only text arrives.
    const body = await request.json().catch(() => null);
    if (typeof body?.text !== "string") {
      return Response.json({ error: "Choose a PDF or paste your CV text." }, { status: 400 });
    }

    const rawText = sanitizeExtractedText(body.text);

    if (rawText.length < MIN_TEXT_LENGTH) {
      return Response.json(
        { error: "Couldn't read enough text from your CV. It may be a scan. Paste your CV text instead." },
        { status: 422 }
      );
    }

    if (rawText.length > MAX_TEXT_LENGTH) {
      return Response.json(
        { error: "Your CV text is too long. Keep it under 50,000 characters." },
        { status: 400 }
      );
    }

    const read = async (model, note = "") => {
      const completion = await chat({
        model,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: `${rawText}${note}` },
        ],
        response_format: { type: "json_object" },
        temperature: 0.1,
        max_tokens: 8192,
      });
      return parseResumeFromResponse(completion.choices[0]?.message?.content || "");
    };

    // Retry once: the model occasionally returns truncated or malformed JSON.
    let parsed = await read(MODEL_FAST).catch((error) => {
      // Groq answers 400 when its JSON mode produced broken JSON. Worth a retry.
      if (error?.status && error.status !== 400) throw error;
      console.warn("Resume parse failed, retrying:", error.message);
      return read(MODEL_SMART);
    });

    // The model has put one job's dates on every job. When the text does not
    // back a date up, ask the stronger model once, then keep the better answer.
    const problems = dateProblems(parsed, rawText);
    if (problems.length) {
      console.warn(`Resume parse: ${problems.length} date(s) not backed by the CV text, retrying`);
      const wrong = problems.map(({ section, i, field, value }) => `- ${section} entry ${i + 1}: ${field} "${value}"`);
      const second = await read(
        MODEL_SMART,
        `\n\n---\nAn earlier attempt at this resume got these dates wrong. Read each entry's own dates again:\n${wrong.join("\n")}`,
      ).catch((error) => {
        console.warn("Resume date retry failed:", error?.status ?? error.message);
        return null;
      });
      if (second && second.work.length >= parsed.work.length && dateProblems(second, rawText).length < problems.length) {
        parsed = second;
      }
    }
    // Whatever is still unsupported is emptied, so My CV asks for it.
    parsed = checkDates(parsed, rawText);

    return Response.json({ data: parsed, rawText });
  } catch (error) {
    console.error("Resume upload error:", error?.status, error?.message);
    if (error?.status === 429) {
      return Response.json(
        { error: "We're busy right now. Wait a few minutes and try again." },
        { status: 503 }
      );
    }
    return Response.json(
      { error: "Couldn't read your CV. Try again, or upload a different PDF." },
      { status: 500 }
    );
  }
}
