import mongoose from "mongoose";
import { parseTailorResponse } from "@/utils/tailor-parser";
import User from "@/models/User";
import TailoredCV from "@/models/TailoredCV";
import Application from "@/models/Application";
import { httpUrl } from "@/lib/tailored-preview";
import { chat, MODEL_SMART } from "@/lib/groq";
import { relevanceNotes } from "@/lib/jev";
import { keepClaimedSkills } from "@/lib/skill-guard";
import { bulletsOf, cvToText, jobToText } from "@/lib/ats/rules";
import { hasTerm, isBarelyChanged, rewriteStats } from "@/lib/bullet-diff";
import { lockFacts, lockLetter, pointsOf, unsupportedTerms } from "@/lib/cv-facts";
import { trimLetter } from "@/lib/letter-audit";
import { normalizeCv } from "@/lib/cv-patch";
import { mapCertifications, mapReferences } from "@/utils/resume-parser";

export class TailorError extends Error {
  constructor(message) {
    super(message);
    this.name = "TailorError";
  }
}

// "Rewrite it" alone gets synonyms swapped in place. A method and an example
// get a new sentence.
const HOW_TO_REWRITE = `  How to rewrite one highlight:
  1. Find the result, the purpose or the people served in it, whichever this job cares about most. Put that first.
  2. Put the method, tool or routine after it. The new sentence must run in a different order from the old one.
  3. Cut filler. Aim for 12 to 24 words, and keep every number and tool name.
  Example. Old: "Maintained a stock database in Access used by three branches to track weekly deliveries, reducing missing items by 12%"
  Too close, rejected: "Managed an Access stock database used by three branches for tracking weekly deliveries, cutting missing items by 12%"
  Good: "Cut missing items by 12% across three branches by tracking weekly deliveries in an Access database"
  Good, for a job about serving teams: "Gave three branches one Access record of weekly deliveries, which cut missing items by 12%"`;

export const TAILOR_SYSTEM_PROMPT = `You are an expert CV tailoring assistant and career coach. Given a reference CV (JSON) and job requirements, you will:

1. Rewrite the CV to be optimized for the specific role and to pass Applicant Tracking Systems (ATS)
2. Generate a matching cover letter

Write the CV and cover letter in the same language as the job posting. JSON keys stay in English.

Return ONLY valid JSON with this exact structure:
{
  "cv": {
    "basics": {
      "label": "Job-relevant title",
      "summary": "Rewritten 3-4 sentence summary targeting this role"
    },
    "work": [
      {
        "id": 0,
        "highlights": [
          { "from": 0, "text": "Highlight 0 rewritten for the target role" },
          { "from": 1, "text": "Highlight 1 rewritten for the target role" }
        ]
      }
    ],
    "skills": [
      { "name": "Category", "keywords": ["skill1", "skill2"] }
    ]
  },
  "coverLetter": "Full cover letter text with paragraphs separated by newlines...",
  "keywordsInjected": [
    { "keyword": "React", "location": "Summary" },
    { "keyword": "CI/CD", "location": "Work entry 1, highlight 2" }
  ]
}

Keyword strategy (do this first, internally):
- Extract 15-20 key terms from the job description. Separate HARD skills (technologies, tools, methods, certifications, domain nouns) from SOFT skills (communication, leadership, collaboration).
- ATS weight hard skills far more heavily than soft skills, so prioritize hard-skill terms, and only inject terms the candidate can genuinely support from their real experience.
- Mirror the job's EXACT terminology and spelling. If the posting says "CI/CD", use "CI/CD" (not "continuous integration"); if it says "Node.js", don't write "NodeJS".

CV Tailoring Rules:
- "id" is the id of the work entry in the reference CV. Return one entry per id, and only its rewritten highlights. Names, employers, titles, dates and education are copied from the reference CV for you, so do not return them.
- "from" is the number of the reference highlight you are rewriting. Return at most one highlight per reference highlight. A highlight with no reference highlight behind it is deleted, so never add extra ones.
- "label" is the target job title only when the candidate has done that kind of work. Otherwise use the title they have held that is closest to it.
- Rewrite the professional summary as 3-4 sentences: lead with that same title and years of experience, then weave in the top 3-5 hard keywords the candidate can support. When the candidate is changing field, say what carries over. Never claim experience in the new field. Do NOT dump a comma-separated keyword list.
- Rewrite work highlights as achievement statements, not duty lists. Use the pattern: strong action verb, what was done, and the result when the reference highlight states one. Start each with a distinct, strong action verb (Led, Built, Reduced, Shipped, Automated) and never reuse the same opener twice in one role.
- QUANTIFY wherever the source CV supports it (%, $, time saved, scale, counts). PRESERVE every real number from the reference CV. NEVER invent, inflate, or guess metrics that aren't in the original. If the reference highlight states no result, do not write one: no "improving efficiency", "boosting engagement" or "enabling better decisions" on the end. Say what was done, for whom and at what scale, and stop.
- Keep every highlight of a role that has five or fewer. In longer roles you may leave out the weakest and least relevant ones, but keep at least five.
- Order each role's highlights by how much this job cares about them, the strongest match first.
- Never raise the candidate's level of responsibility. "Helped with", "assisted" and "supported" do not become "led", "managed" or "owned".
- Do not use: spearheaded, orchestrated, leveraged, facilitated, championed, proven track record, proven ability, results-oriented, seamless, robust, cutting-edge, innovative, best practices. Use the plain verb: led, ran, used, set up, built.
- Rewrite EVERY highlight you keep, in older roles as much as in the latest one. Use the job's wording for the same work. Swapping words while the sentence keeps its order is not a rewrite and is rejected. The facts and numbers stay exactly as they were.
${HOW_TO_REWRITE}
- Each highlight is a single sentence, plain text, no leading bullets or dashes.
- Draw ONLY from the reference CV's existing experience: rephrase it, but NEVER invent new experience, employers, projects, tools, or outcomes. Work the job asks for that the candidate has not done stays out of the CV.
- Weave job keywords naturally across highlights, not just the first one. No keyword stuffing, every keyword must read naturally in context.
- Include ALL work entry ids from the reference CV, do not drop roles.
- Skills section: reorder so job-matching skills come first. Aim for roughly 70% hard skills / 30% soft skills. Only list a skill if it appears in the reference CV or is a genuine, obvious synonym of one. Do NOT add skills the candidate never claimed.
- Track every job keyword you injected in "keywordsInjected" with the keyword and where it was placed.

Cover Letter Rules:
- Write the cover letter specifically for the exact job title and company provided, it must be obvious which role the candidate is applying for
- The first sentence names the role and the company, and gives the strongest real reason this candidate fits it. Never open with "I am writing to", "I am pleased to" or "I am excited to".
- Pick the 3-4 requirements this job cares about most. Answer each with one achievement from the CV, with its employer and its figure exactly as the CV gives them
- Use the job's own terminology (skills, tools, domain language), mirror phrasing from the requirements and responsibilities sections
- Write 3-4 paragraphs: why this role fits, the achievements that prove it, what the candidate would work on first given the responsibilities listed, and a short closing
- For why this company, use only what the posting says about the work. Never invent a mission, a value, a product or news about the company
- Plain, direct and warm. Active voice, mixed sentence lengths
- Read each sentence back: if it could sit in a letter to any other company, rewrite it or cut it
- Do NOT repeat the CV verbatim, complement it with narrative that shows fit for this role
- Quantify impact where the CV supports it, and never invent numbers, tools or experience the candidate doesn't have. Where the job asks for something they lack, write about the closest real work instead of claiming it
- Never use: passionate about, hard worker, team player, proven track record, strong track record, honed, data-driven, actionable insights, perfect fit, unique opportunity, stakeholder alignment, or any phrase banned above
- Do not say a skill "mirrors" or "translates directly to" work the candidate has not done. Say what they did, and that the rest is new to them
- 250-350 words. Start with a greeting such as "Dear Hiring Manager," and end with the candidate's name

If a "## Candidate context" section is present, let it steer emphasis only, never facts:
- A goal of breaking into tech or switching fields means leading with transferable experience and reframing existing highlights in the target role's vocabulary.
- A blocker about not getting responses means leaning harder on the hard-skill keyword strategy above and on scannable, front-loaded highlights.
- A late search stage (interviewing, or holding an offer) means favouring depth and seniority signals over breadth.
The rule against inventing numbers or experience the candidate does not have still overrides all of this.

If a "## Relevance signals" section is present, a separate model has already judged the reference CV against this job:
- Lead each role with its "Directly relevant" highlights and spend most of that role's highlights on them.
- Keep "Not relevant" highlights short, or drop them when the role has more than five.
- List "Skills this job asks for" first in the skills section.
Every role must still appear, and nothing may be invented.`;

const REWRITE_SYSTEM_PROMPT = `You rewrite CV highlights for a target job. An earlier attempt came back too close to the original. Return ONLY valid JSON: { "cv": { "work": [{ "id": 0, "highlights": [{ "from": 0, "text": "..." }] }] } }

Rules:
- Return every id you are given, with exactly one rewritten highlight for each highlight you are given. "from" is the number of the highlight it rewrites.
- Use the job's wording where it describes the same work.
${HOW_TO_REWRITE}
- Never raise the level of responsibility: "helped" does not become "led". Do not use spearheaded, orchestrated, leveraged, facilitated or championed.
- Keep every fact and every number exactly. Never add a number, tool, employer or outcome that is not in that highlight.
- One sentence each, plain text, no leading bullets or dashes. Write in the language of the target job.`;

// The posting's keywords this CV has nothing to back up, named so the model
// does not spend highlights on claims lockFacts would undo.
const offLimits = (referenceCV, jobData) => {
  const terms = unsupportedTerms(referenceCV, jobData);
  return terms.length
    ? `\n\n## Not in this CV\nThe candidate's CV never shows these. Do not use them in highlights, the summary or skills, and do not claim them in the letter: ${terms.join(", ")}`
    : "";
};

const numbered = (description) => pointsOf(description).map((text, from) => ({ from, text }));

// A role goes back when this share of its highlights barely moved.
const RETRY_SHARE = 1 / 3;

const barelyChanged = (role, original) => {
  const originals = bulletsOf(original.description);
  const lines = bulletsOf(role.description);
  return lines.length ? lines.filter((line) => isBarelyChanged(line, originals)).length / lines.length : 0;
};

/**
 * One more pass over the roles whose highlights still read like the original.
 * Best effort: any failure keeps the first version.
 */
async function rewriteStaleRoles(cv, referenceCV, jobData) {
  const reference = normalizeCv(referenceCV);
  const stale = cv.work.flatMap((role, id) => (barelyChanged(role, reference.work[id]) >= RETRY_SHARE ? [id] : []));
  if (!stale.length) return cv;

  try {
    const completion = await chat({
      model: MODEL_SMART,
      messages: [
        { role: "system", content: REWRITE_SYSTEM_PROMPT },
        {
          role: "user",
          content: `## Target job
${jobData.title} at ${jobData.company}
${[...(jobData.requirements || []), ...(jobData.responsibilities || [])].map((r) => `- ${r}`).join("\n")}

## Highlights to rewrite
${JSON.stringify(stale.map((id) => ({ id, position: cv.work[id].position, highlights: numbered(reference.work[id].description) })))}${offLimits(referenceCV, jobData)}`,
        },
      ],
      response_format: { type: "json_object" },
      temperature: 0.5,
      max_tokens: 3000,
    });
    const { tailoredCV } = parseTailorResponse(completion.choices[0]?.message?.content || "");
    const second = lockFacts({ ...cv, work: tailoredCV.work }, referenceCV, jobData);
    const work = cv.work.map((role, id) => {
      const better =
        stale.includes(id) &&
        tailoredCV.work.some((w) => Number(w.id) === id) &&
        bulletsOf(second.work[id].description).length >= bulletsOf(role.description).length &&
        barelyChanged(second.work[id], reference.work[id]) < barelyChanged(role, reference.work[id]);
      return better ? second.work[id] : role;
    });
    return { ...cv, work };
  } catch (error) {
    console.warn("Highlight rewrite skipped:", error?.status ?? error.message);
    return cv;
  }
}

function buildUserMessage(referenceCV, jobData) {
  const work = normalizeCv(referenceCV).work.map(({ description, ...role }, id) => ({ id, ...role, highlights: numbered(description) }));
  const cv = { ...referenceCV, work };
  return `## Reference CV
${JSON.stringify(cv)}

## Target Job
Title: ${jobData.title}
Company: ${jobData.company}
Location: ${jobData.location || "Not specified"}
Type: ${jobData.type || "Not specified"}

Requirements:
${(jobData.requirements || []).map((r) => `- ${r}`).join("\n")}

Responsibilities:
${(jobData.responsibilities || []).map((r) => `- ${r}`).join("\n")}

Qualifications:
${(jobData.qualifications || []).map((q) => `- ${q}`).join("\n")}${offLimits(referenceCV, jobData)}

Please tailor the CV for this specific role and generate a cover letter that clearly addresses the ${jobData.title} position at ${jobData.company}.`;
}

/**
 * Tailors and saves a CV plus cover letter for one job, and creates the
 * matching Application row. Callers handle auth, premium and input limits, and
 * must connectDB() first. Throws TailorError when the model output is unusable.
 */
export async function tailorCvForUser({
  userId,
  referenceCV,
  jobData,
  jobUrl,
  matchScore,
  matchGrade,
  applicationExtra = {},
  // A saved CV of this user's to write over, for "tailor again". No new
  // TailoredCV or Application row is made then.
  replaceId,
}) {
  const userMessage = buildUserMessage(referenceCV, jobData);

  // Onboarding answers, when the user gave them. Skippers and legacy users
  // have none, and the prompt stays byte-identical to what it was for them.
  const [user, relevance] = await Promise.all([
    User.findById(userId).select("onboarding").lean(),
    relevanceNotes(referenceCV, jobData),
  ]);
  const contextLines = [
    ["Goal", user?.onboarding?.goal],
    ["Search stage", user?.onboarding?.stage],
    ["Biggest blocker", user?.onboarding?.blocker],
  ]
    .filter(([, value]) => Boolean(value))
    .map(([label, value]) => `${label}: ${value}`);

  const withContext = contextLines.length
    ? `${userMessage}\n\n## Candidate context\n${contextLines.join("\n")}`
    : userMessage;
  const promptMessage = relevance
    ? `${withContext}\n\n## Relevance signals\n${relevance}`
    : withContext;

  const generate = () =>
    chat({
      model: MODEL_SMART,
      messages: [
        { role: "system", content: TAILOR_SYSTEM_PROMPT },
        { role: "user", content: promptMessage },
      ],
      response_format: { type: "json_object" },
      temperature: 0.3,
      max_tokens: 8192,
    });

  // Retry once: the model occasionally returns truncated/malformed JSON, or
  // leaves the cover letter out. A CV without a letter beats no CV at all.
  let parsed;
  for (let attempt = 0; attempt < 2; attempt++) {
    const completion = await generate().catch((err) => {
      if (parsed) return null;
      throw err;
    });
    const responseText = completion?.choices[0]?.message?.content;
    if (!responseText) continue;
    try {
      const reply = parseTailorResponse(responseText);
      // Facts are filled in from the reference CV, so a reply with no roles
      // would save the old CV as a tailored one.
      if (!reply.tailoredCV.work.length && referenceCV.work?.length) throw new Error("no work entries");
      parsed = reply;
      if (reply.coverLetter.trim()) break;
      console.warn("Tailor reply had no cover letter");
    } catch (err) {
      console.warn(`Tailor parse failed (attempt ${attempt + 1}):`, err.message);
    }
  }

  if (!parsed) throw new TailorError("Couldn't tailor your CV. Try again in a moment.");

  // Invented figures go first, then the letter is cut back if it runs long.
  const coverLetter = trimLetter(lockLetter(parsed.coverLetter, referenceCV, jobData), referenceCV);
  const tailoredCV = await rewriteStaleRoles(lockFacts(parsed.tailoredCV, referenceCV, jobData), referenceCV, jobData);

  // The prompt forbids skills the candidate never claimed, but the model
  // still adds some (Excel, TypeScript...). Drop them before anything is
  // saved, and stop reporting them as keywords we added.
  const guarded = keepClaimedSkills(tailoredCV.skills, referenceCV);
  tailoredCV.skills = guarded.skills;
  if (guarded.dropped.length) console.warn(`Tailor dropped ${guarded.dropped.length} unclaimed skill(s)`);

  // The model lists the keywords it added. Only count the ones that are really
  // in the posting and the new CV, and were not in the old one.
  const before = cvToText(referenceCV);
  const after = cvToText(tailoredCV);
  const posting = jobToText(jobData);
  const listed = new Set();
  const keywordsInjected = parsed.keywordsInjected.filter(({ keyword }) => {
    const key = String(keyword).trim().toLowerCase();
    if (!key || listed.has(key) || !hasTerm(posting, key) || !hasTerm(after, key) || hasTerm(before, key)) return false;
    listed.add(key);
    return true;
  });

  // Certifications and referees are facts, so they are copied from the
  // reference CV as they are. The model never gets to rename or invent one.
  tailoredCV.certifications = mapCertifications(referenceCV);
  tailoredCV.references = mapReferences(referenceCV);

  // Saved here, not by the client, so a free user's preview can never
  // overwrite the full document they unlock later.
  const document = {
    jobTitle: jobData.title || "",
    jobCompany: jobData.company || "",
    jobUrl: httpUrl(jobUrl),
    jobData,
    ...tailoredCV,
    coverLetter,
  };
  const replaced = mongoose.isValidObjectId(replaceId)
    ? await TailoredCV.findOneAndUpdate({ _id: replaceId, userId }, document, { new: true })
    : null;
  const saved = replaced ?? (await TailoredCV.create({ userId, ...document }));

  let application = null;
  if (!replaced) {
    try {
      application = await Application.create({
        userId,
        tailoredCVId: saved._id,
        jobTitle: jobData.title || "",
        jobCompany: jobData.company || "",
        jobUrl: httpUrl(jobUrl),
        status: "evaluated",
        statusHistory: [{ status: "evaluated", date: new Date(), note: "CV tailored" }],
        matchScore: Number.isFinite(matchScore) ? matchScore : undefined,
        matchGrade: typeof matchGrade === "string" ? matchGrade : undefined,
        ...applicationExtra,
      });
    } catch (appErr) {
      console.error("Auto-create application error (non-fatal):", appErr);
    }
  }

  return {
    saved,
    application,
    tailoredCV,
    coverLetter,
    keywordsInjected,
    droppedSkills: guarded.dropped,
    rewrite: rewriteStats(referenceCV, tailoredCV),
  };
}
