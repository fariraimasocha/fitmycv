import { bulletQuality, checkCv, cvToText, experienceYears, jobToText } from "./rules.js";
import { scoreResumeJobMatch } from "../resume-job-match.js";

// What the ATS score is made of. Arithmetic only, no model call: the same CV
// and job always give the same number. It is FitMyCV's own measure, not a
// score any employer's system produces. The AI opinion lives in /api/ats-review.
const WEIGHTS = { skills: 30, keywords: 25, experience: 15, readability: 20, bullets: 10 };

export function atsReport(cv, jobData, now = Date.now()) {
  const report = checkCv(cv, now);
  if (!jobData) return { ...report, parts: [], coverage: null };

  // Without the employer's name: "Finch Health" is not two missing keywords.
  const match = scoreResumeJobMatch(jobToText({ ...jobData, company: "" }), cvToText(cv), {
    cvYears: experienceYears(cv?.work, now),
    // Held titles only. The headline is rewritten towards the job, so it proves nothing.
    cvTitles: (cv?.work || []).map((w) => w?.position || ""),
    jobTitle: jobData.title || "",
  });

  // Null means the posting gave nothing to measure. That part is left out and
  // the others are scaled up, rather than scored on a guess.
  const measured = {
    skills: match.skills.asked ? match.skills.score : null,
    keywords: match.keywords.terms.length ? match.keywords.score : null,
    experience: match.experience.measured ? match.experience.score : null,
    readability: report.score,
    bullets: bulletQuality(cv),
  };
  // A posting that names one or two skills says little, so each skill it names
  // is worth 10 points up to the full weight.
  const weights = { ...WEIGHTS, skills: Math.min(WEIGHTS.skills, match.skills.asked * 10) };
  const used = Object.entries(measured).filter(([, score]) => score !== null);
  const total = used.reduce((sum, [key]) => sum + weights[key], 0);
  const parts = used.map(([key, score]) => ({ key, score, weight: Math.round((weights[key] / total) * 100) }));
  const weighted = Math.round(used.reduce((sum, [key, score]) => sum + score * weights[key], 0) / total);

  return {
    ...report,
    score: Math.min(weighted, report.ceiling),
    parts,
    // What the years and seniority part compared, so the page can say it.
    experience: {
      requiredYears: match.experience.requiredYears,
      cvYears: match.experience.cvYears,
      levelGap: match.experience.levelGap,
    },
    coverage: {
      matchedCount: match.keywords.present.length,
      total: match.keywords.terms.length,
      matched: match.keywords.present.map((t) => t.term),
      missing: match.keywords.missing.map((t) => t.term),
      stuffed: match.keywords.stuffed,
      skillsMatched: match.skills.strong,
      skillsMissing: match.skills.missing,
    },
  };
}

/**
 * Points each part could still add to the score, largest first: its weight
 * times what it is missing. Parts with less than a point to give are left out.
 */
export function pointsAvailable(parts = []) {
  return parts
    .map(({ key, score, weight }) => ({ key, points: Math.round(((100 - score) * weight) / 100) }))
    .filter((part) => part.points > 0)
    .sort((a, b) => b.points - a.points);
}
