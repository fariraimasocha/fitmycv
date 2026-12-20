import { parseJobFromResponse } from "@/utils/job-parser";
import { chat, MODEL_FAST } from "@/lib/groq";

// Shared by the job link flow and Autopilot, so a crawled posting and a pasted
// one come out in the same shape.
export const JOB_PARSE_PROMPT = `You are an expert job listing parser. Given the raw text content scraped from a job posting page, extract the structured job information. Return ONLY valid JSON with no additional text.

Use this exact schema:
{
  "title": "Job title",
  "company": "Company name",
  "location": "Job location (city, state, remote, etc.)",
  "type": "Full-time, Part-time, Contract, etc.",
  "requirements": ["Required skill 1", "Required skill 2"],
  "responsibilities": ["Responsibility 1", "Responsibility 2"],
  "qualifications": ["Qualification 1", "Qualification 2"],
  "salary": "Salary range if listed, or empty string",
  "keywords": ["keyword1", "keyword2", "keyword3"]
}

Rules:
- Extract ALL relevant information from the job posting
- "requirements" should list key technical and soft skills required
- "responsibilities" should list main duties and tasks
- "qualifications" should list education, certifications, years of experience
- "keywords" should list 15-20 key technical skills, tools, frameworks, and domain terms that the job emphasizes most. Extract specific technologies (e.g. "React", "AWS", "Python") and domain concepts (e.g. "CI/CD", "microservices", "agile"). These are the terms an ATS would scan for.
- If a field is not found, use an empty string or empty array
- Return ONLY the JSON object, no markdown, no explanation

IMPORTANT - Extraction Strategy:
- The page text may be noisy, partial, or mixed with unrelated content (navigation, ads, sidebar text). Focus on the job description body.
- LinkedIn and similar sites often embed requirements inside prose paragraphs rather than clean bullet lists. Read the ENTIRE text carefully and infer requirements, responsibilities, and qualifications even when they are not explicitly labeled.
- If the description says things like "you will...", "you should have...", "we're looking for someone who...", "experience with...", these are requirements or qualifications - extract them.
- Always return at least 3-5 items per array field if the job posting contains a meaningful description. Try hard to populate every field.
- Do NOT return empty arrays if there is any text describing the role - infer from context.`;

export async function parseJobText(text) {
  const completion = await chat({
    model: MODEL_FAST,
    messages: [
      { role: "system", content: JOB_PARSE_PROMPT },
      { role: "user", content: text },
    ],
    temperature: 0.1,
    max_tokens: 4096,
  });

  const responseText = completion.choices[0]?.message?.content;
  if (!responseText) throw new Error("The job parser returned nothing.");
  return parseJobFromResponse(responseText);
}
