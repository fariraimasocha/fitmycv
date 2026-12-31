// Client-side resume ↔ job match. Same contract as the ATS keyword checker:
// no API, no upload, a heuristic you can re-run offline. It is not a vendor
// ATS score. It reports vocabulary overlap split into skills, keywords, and
// a light experience signal (years + seniority + role phrases).

import { companyWords, isContent, stem, tokenize } from "./keywords.js";

// Canonical skill → aliases. Order aliases longest-first when matching.
const SKILL_ALIASES = [
  ["CI/CD", ["ci/cd", "ci cd", "continuous integration", "continuous delivery", "continuous deployment"]],
  ["GraphQL", ["graphql"]],
  ["TypeScript", ["typescript"]],
  ["JavaScript", ["javascript"]],
  ["React", ["react", "react.js", "reactjs"]],
  ["Next.js", ["next.js", "nextjs", "next js"]],
  ["Node.js", ["node.js", "nodejs", "node js"]],
  ["Vue", ["vue", "vue.js", "vuejs"]],
  ["Angular", ["angular"]],
  ["Python", ["python"]],
  ["Django", ["django"]],
  ["Flask", ["flask"]],
  ["FastAPI", ["fastapi", "fast api"]],
  ["Java", ["java"]],
  ["Spring", ["spring boot", "spring"]],
  ["Kotlin", ["kotlin"]],
  ["Swift", ["swift"]],
  ["Go", ["golang"]],
  ["Rust", ["rust"]],
  ["Ruby", ["ruby"]],
  ["Rails", ["ruby on rails", "rails"]],
  ["PHP", ["php"]],
  ["C#", ["c#", "csharp", "c sharp"]],
  [".NET", [".net", "dotnet", "dot net"]],
  ["C++", ["c++"]],
  ["SQL", ["sql"]],
  ["PostgreSQL", ["postgresql", "postgres"]],
  ["MySQL", ["mysql"]],
  ["MongoDB", ["mongodb", "mongo"]],
  ["Redis", ["redis"]],
  ["AWS", ["aws", "amazon web services"]],
  ["Azure", ["azure", "microsoft azure"]],
  ["GCP", ["gcp", "google cloud", "google cloud platform"]],
  ["Docker", ["docker"]],
  ["Kubernetes", ["kubernetes", "k8s"]],
  ["Terraform", ["terraform"]],
  ["Linux", ["linux"]],
  ["Git", ["git"]],
  ["GitHub", ["github"]],
  ["GitLab", ["gitlab"]],
  ["REST", ["restful", "rest api", "rest apis"]],
  ["gRPC", ["grpc"]],
  ["HTML", ["html"]],
  ["CSS", ["css"]],
  ["Tailwind", ["tailwind", "tailwindcss", "tailwind css"]],
  ["Sass", ["sass", "scss"]],
  ["Redux", ["redux"]],
  ["Apollo", ["apollo"]],
  ["Prisma", ["prisma"]],
  ["Pandas", ["pandas"]],
  ["NumPy", ["numpy"]],
  ["PyTorch", ["pytorch"]],
  ["TensorFlow", ["tensorflow"]],
  ["Machine learning", ["machine learning", "ml"]],
  ["Data analysis", ["data analysis", "data analytics"]],
  ["Excel", ["excel", "microsoft excel"]],
  ["Tableau", ["tableau"]],
  ["Power BI", ["power bi", "powerbi"]],
  ["Salesforce", ["salesforce"]],
  ["HubSpot", ["hubspot"]],
  ["Figma", ["figma"]],
  ["Sketch", ["sketch"]],
  ["Jira", ["jira"]],
  ["Confluence", ["confluence"]],
  ["Agile", ["agile"]],
  ["Scrum", ["scrum"]],
  ["Kanban", ["kanban"]],
  ["Project management", ["project management"]],
  ["Product management", ["product management"]],
  ["Stakeholder management", ["stakeholder management"]],
  ["People management", ["people management"]],
  ["OKRs", ["okrs", "okr"]],
  ["A/B testing", ["a/b testing", "ab testing"]],
  ["SEO", ["seo", "search engine optimisation", "search engine optimization"]],
  ["SEM", ["sem"]],
  ["Google Analytics", ["google analytics", "ga4"]],
  ["Content strategy", ["content strategy"]],
  ["Copywriting", ["copywriting"]],
  ["Account management", ["account management"]],
  ["Business development", ["business development"]],
  ["Customer success", ["customer success"]],
  ["Financial modelling", ["financial modelling", "financial modeling"]],
  ["Forecasting", ["forecasting"]],
  ["Budgeting", ["budgeting"]],
  ["GAAP", ["gaap"]],
  ["IFRS", ["ifrs"]],
  ["QuickBooks", ["quickbooks"]],
  ["SAP", ["sap"]],
  ["HRIS", ["hris"]],
  ["Recruiting", ["recruiting", "recruitment"]],
  ["Onboarding", ["onboarding"]],
  ["HIPAA", ["hipaa"]],
  ["EMR", ["emr", "ehr"]],
  ["Clinical research", ["clinical research"]],
  ["Patient care", ["patient care"]],
  ["Communication", ["communication"]],
  ["Leadership", ["leadership"]],
  ["Problem solving", ["problem solving", "problem-solving"]],
  ["Collaboration", ["collaboration"]],
  ["Presentation", ["presentation", "presentations"]],
  ["Negotiation", ["negotiation"]],
  ["Mentoring", ["mentoring", "mentorship"]],
];

const SENIORITY = [
  { label: "intern", rank: 0, patterns: ["intern", "internship"] },
  { label: "entry level", rank: 1, patterns: ["entry-level", "entry level", "graduate"] },
  { label: "junior", rank: 2, patterns: ["junior"] },
  { label: "mid level", rank: 3, patterns: ["mid-level", "mid level", "intermediate"] },
  { label: "senior", rank: 4, patterns: ["senior"] },
  { label: "staff", rank: 5, patterns: ["staff"] },
  { label: "lead", rank: 5, patterns: ["lead", "tech lead", "team lead"] },
  { label: "principal", rank: 6, patterns: ["principal"] },
  { label: "manager", rank: 5, patterns: ["manager", "engineering manager"] },
  { label: "director", rank: 6, patterns: ["director", "head of"] },
];

// Weighting ported from Reactive Resume's jd/match.ts: terms under a
// requirements heading count for more than the company blurb, and names on the
// curated skill list count for more than generic words.
const REQUIREMENTS_HEADING =
  /\b(?:requirement|qualification|must[- ]have|nice[- ]to[- ]have|what you(?:'| a|)ll (?:need|bring)|about you|we(?:'| a|)re looking for|your (?:profile|background)|you (?:have|bring)|minimum|preferred)/i;
const REQUIREMENTS_BOOST = 1.5;
const KNOWN_SKILL_BOOST = 2;
const SKILL_BY_FORM = new Map(SKILL_ALIASES.flatMap(([skill, aliases]) => aliases.map((alias) => [alias, skill])));
const SKILL_FORMS = new Set(SKILL_BY_FORM.keys());
// A CV that shows the key shows the value too: GitHub is Git with a website.
const IMPLIED_SKILLS = { GitHub: "Git", GitLab: "Git" };

// A specialist repeats their own field, so calling a term stuffed takes all
// three: many uses, far more than the posting, and a real share of the CV.
const STUFFING_MIN_COUNT = 8;
const STUFFING_MULTIPLIER = 5;
const STUFFING_MIN_DENSITY = 0.015;

function extractTerms(text, limit) {
  const unigrams = new Map();
  const bigrams = new Map();
  const bump = (map, term, inRequirements) => {
    const entry = map.get(term) || { count: 0, inRequirements: false };
    entry.count += 1;
    entry.inRequirements ||= inRequirements;
    map.set(term, entry);
  };

  const company = companyWords(text);
  let inRequirements = false;
  for (const line of text.split(/\n+/)) {
    // A heading flips this line and every line after it into the requirements.
    if (REQUIREMENTS_HEADING.test(line)) inRequirements = true;
    const tokens = tokenize(line).map((token) => (company.has(token) ? "" : token));
    tokens.forEach((token, i) => {
      if (isContent(token)) bump(unigrams, token, inRequirements);
      const next = tokens[i + 1];
      if (!isContent(token) || !isContent(next)) return;
      bump(bigrams, `${token} ${next}`, inRequirements);
    });
  }

  const weigh = (term, entry, base) =>
    entry.count *
    base *
    (entry.inRequirements ? REQUIREMENTS_BOOST : 1) *
    (SKILL_FORMS.has(term) ? KNOWN_SKILL_BOOST : 1);

  const scored = [
    ...[...bigrams.entries()]
      .filter(([, entry]) => entry.count >= 2)
      .map(([term, entry]) => ({
        term,
        count: entry.count,
        score: weigh(term, entry, 1.8),
        words: term.split(" "),
      })),
    ...[...unigrams.entries()].map(([term, entry]) => ({
      term,
      count: entry.count,
      score: weigh(term, entry, 1),
      words: [term],
    })),
  ].sort((a, b) => b.score - a.score);

  const kept = [];
  const stems = new Set();
  for (const item of scored) {
    // "notifications" and "notification" are one term, not two to miss.
    const stemmed = item.words.map(stem).join(" ");
    const covered =
      stems.has(stemmed) ||
      (item.words.length === 1 &&
        kept.some((other) => other.words.length > 1 && other.words.includes(item.term)));
    if (covered) continue;
    kept.push(item);
    stems.add(stemmed);
    if (kept.length >= limit) break;
  }
  return kept;
}

function normalizeForSearch(text) {
  return ` ${text.toLowerCase().replace(/[^\p{L}\p{N}+#./\s-]/gu, " ")} `;
}

function containsAlias(haystack, alias) {
  const needle = alias.toLowerCase();
  if (needle.includes(" ") || /[^a-z0-9]/.test(needle)) {
    return haystack.includes(` ${needle} `) || haystack.includes(needle);
  }
  return new RegExp(`[^a-z0-9]${needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[^a-z0-9]`).test(
    haystack
  );
}

export function extractSkills(text) {
  const haystack = normalizeForSearch(text);
  const found = [];
  const seen = new Set();

  for (const [canonical, aliases] of SKILL_ALIASES) {
    if (seen.has(canonical)) continue;
    const hit = aliases.some((alias) => containsAlias(haystack, alias));
    if (!hit) continue;
    seen.add(canonical);
    found.push(canonical);
  }
  return found;
}

function extractYears(text) {
  return [...text.matchAll(/(\d+)\s*\+?\s*(?:years?|yrs?)/gi)]
    .map((match) => Number(match[1]))
    .filter((n) => n >= 1 && n <= 40);
}

function extractSeniority(text) {
  let best = null;
  for (const row of SENIORITY) {
    // Whole words, so "internal" is not an intern and "leading" is not a lead.
    if (row.patterns.some((pattern) => new RegExp(`\\b${pattern}\\b`, "i").test(text))) {
      if (!best || row.rank > best.rank) best = row;
    }
  }
  return best;
}

function yearsScore(jobYears, cvYears) {
  if (!jobYears.length) return null;
  const required = Math.max(...jobYears);
  if (!cvYears.length) return 35;
  const have = Math.max(...cvYears);
  if (have >= required) return 100;
  if (have >= required - 2) return 70;
  if (have >= Math.ceil(required / 2)) return 45;
  return 25;
}

function seniorityScore(jobLevel, cvLevel) {
  if (!jobLevel) return null;
  if (!cvLevel) return 40;
  if (cvLevel.rank >= jobLevel.rank) return 100;
  if (cvLevel.rank === jobLevel.rank - 1) return 70;
  return 35;
}

function keywordCoverage(jobText, cvText, cvSkills, limit = 24) {
  const terms = extractTerms(jobText, limit);
  const rawTokens = tokenize(cvText);
  const cvTokens = rawTokens.map(stem);
  const cvCounts = new Map();
  const count = (term) => cvCounts.set(term, (cvCounts.get(term) || 0) + 1);
  cvTokens.forEach((token, i) => {
    count(token);
    const next = cvTokens[i + 1];
    if (next) count(`${token} ${next}`);
  });
  // The tokeniser keeps "Vue.js" and "Database/Linux" whole, so their parts
  // count as well, or "vue" and "linux" are reported missing.
  for (const token of rawTokens) {
    if (!/[./-]/.test(token)) continue;
    for (const part of token.split(/[./-]/)) if (part.length > 1) count(stem(part));
  }
  const hasSkill = new Set(cvSkills);
  const scored = terms.map((item) => {
    const words = item.words.map(stem);
    return {
      ...item,
      // A skill the skills part found is found here too, whatever its spelling.
      present: words.every((word) => cvCounts.has(word)) || hasSkill.has(SKILL_BY_FORM.get(item.term)),
      cvCount: cvCounts.get(words.join(" ")) || 0,
    };
  });
  const weightTotal = scored.reduce((sum, item) => sum + item.score, 0);
  const weightHit = scored
    .filter((item) => item.present)
    .reduce((sum, item) => sum + item.score, 0);

  return {
    terms: scored,
    score: weightTotal ? Math.round((weightHit / weightTotal) * 100) : 0,
    missing: scored.filter((item) => !item.present),
    present: scored.filter((item) => item.present),
    stuffed: scored
      .filter(
        (item) =>
          item.cvCount >= STUFFING_MIN_COUNT &&
          item.cvCount >= item.count * STUFFING_MULTIPLIER &&
          item.cvCount / cvTokens.length >= STUFFING_MIN_DENSITY
      )
      .map((item) => item.term),
  };
}

function skillsCoverage(jobSkills, cvSkills) {
  const cvSet = new Set(cvSkills);
  const strong = jobSkills.filter((skill) => cvSet.has(skill));
  const missing = jobSkills.filter((skill) => !cvSet.has(skill));
  return {
    strong,
    missing,
    asked: jobSkills.length,
    score: jobSkills.length ? Math.round((strong.length / jobSkills.length) * 100) : 0,
  };
}

// `facts` comes from a structured CV: years worked out from role dates, and the
// titles actually held. Pasted text has neither, so there we read the prose.
function experienceCoverage(jobText, cvText, keywords, facts = {}) {
  // Over 15 is the company's age ("30 years in business"), not a requirement.
  const jobYears = extractYears(jobText).filter((n) => n <= 15);
  const cvYears = Number.isFinite(facts.cvYears) ? [facts.cvYears] : extractYears(cvText);
  const jobLevel = extractSeniority(facts.jobTitle ?? jobText);
  const cvLevel = extractSeniority(facts.cvTitles ? facts.cvTitles.join("\n") : cvText);
  const yearPart = yearsScore(jobYears, cvYears);
  const levelPart = seniorityScore(jobLevel, cvLevel);

  const roleTerms = keywords.terms.filter(
    (item) =>
      item.words.length > 1 ||
      ["engineer", "manager", "designer", "analyst", "developer", "nurse", "accountant"].includes(
        item.term
      )
  );
  const roleHits = roleTerms.filter((item) => item.present).length;
  const rolePart = roleTerms.length
    ? Math.round((roleHits / roleTerms.length) * 100)
    : null;

  const parts = [yearPart, levelPart, rolePart].filter((value) => value !== null);
  return {
    score: parts.length
      ? Math.round(parts.reduce((sum, value) => sum + value, 0) / parts.length)
      : keywords.score,
    measured: parts.length > 0,
    requiredYears: jobYears.length ? Math.max(...jobYears) : null,
    cvYears: cvYears.length ? Math.max(...cvYears) : null,
    jobLevel: jobLevel?.label ?? null,
    cvLevel: cvLevel?.label ?? null,
    levelGap: Boolean(jobLevel && (!cvLevel || cvLevel.rank < jobLevel.rank)),
  };
}

const WEAK_KEYWORD_TIPS = new Set([
  "software",
  "engineer",
  "developer",
  "ship",
  "lead",
  "team",
  "role",
  "work",
]);

function isUsefulKeywordTip(term) {
  if (!term || term.length < 3) return false;
  if (/^\d/.test(term)) return false;
  if (WEAK_KEYWORD_TIPS.has(term)) return false;
  return true;
}

function buildImprovements({ skills, keywords, experience }) {
  const items = [];

  for (const skill of skills.missing) {
    if (items.length >= 5) break;
    items.push(`Add ${skill} inside a bullet you can honestly evidence, not only a skills list.`);
  }

  const namedSkills = new Set(
    [...skills.missing, ...skills.strong].map((skill) => skill.toLowerCase())
  );

  for (const { term } of keywords.missing) {
    if (items.length >= 5) break;
    if (!isUsefulKeywordTip(term)) continue;
    if (namedSkills.has(term) || [...namedSkills].some((skill) => skill.includes(term))) {
      continue;
    }
    const already = items.some((item) => item.toLowerCase().includes(term));
    if (already) continue;
    items.push(
      `Use the posting's wording for "${term}" if that work is already on your CV under different words.`
    );
  }

  if (
    items.length < 5 &&
    experience.requiredYears &&
    (experience.cvYears === null || experience.cvYears < experience.requiredYears)
  ) {
    items.push(
      `The posting asks for ${experience.requiredYears} years. Put the matching roles near the top so that number is easy to find.`
    );
  }

  if (items.length < 5 && experience.jobLevel && experience.cvLevel !== experience.jobLevel) {
    items.push(
      `The posting reads as ${experience.jobLevel}. Lead with the closest title and scope you actually held.`
    );
  }

  if (items.length < 5 && skills.strong.length) {
    items.push(
      `Keep ${skills.strong[0]} in a result bullet with a number, so it is proof rather than a claim.`
    );
  }

  if (!items.length) {
    items.push(
      "Your CV already covers the posting's main terms. Check that each one sits in a bullet with a result attached."
    );
  }

  return items.slice(0, 5);
}

export function scoreResumeJobMatch(jobText, cvText, facts) {
  const jobSkills = extractSkills(jobText);
  const cvSkills = extractSkills(cvText);
  cvSkills.push(...cvSkills.map((skill) => IMPLIED_SKILLS[skill]).filter(Boolean));
  const keywords = keywordCoverage(jobText, cvText, cvSkills);
  const skills = skillsCoverage(jobSkills, cvSkills);
  const experience = experienceCoverage(jobText, cvText, keywords, facts);

  // A posting that names no skill on the list cannot be scored on skills, so
  // keywords and experience carry the whole number instead of losing 40 points.
  const overall = Math.round(
    skills.asked
      ? skills.score * 0.4 + keywords.score * 0.35 + experience.score * 0.25
      : (keywords.score * 0.35 + experience.score * 0.25) / 0.6
  );

  return {
    overall,
    skills,
    keywords,
    experience,
    improvements: buildImprovements({ skills, keywords, experience }),
  };
}
