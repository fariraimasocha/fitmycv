// Self check for the pure logic behind the free tool components.
//
// ponytail: the helpers live inside .jsx files, which node cannot import, so
// this slices the marked pure region out of each file and imports it as a data
// URL. The upgrade, if a fourth tool needs the same helpers, is to move them
// into lib/ and import them normally.
//
// Run: npm run check:tools

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const REGIONS = {
  "components/tools/BulletRewriter.jsx": [
    "// pure-region-start",
    "// pure-region-end",
  ],
  "components/tools/HeadlineGenerator.jsx": [
    "// pure-helpers:start",
    "// pure-helpers:end",
  ],
  "components/tools/LinkedInUrlFormatter.jsx": [
    "// pure-helpers:start",
    "// pure-helpers:end",
  ],
  "components/tools/DutiesToBullets.jsx": [
    "// pure-helpers:start",
    "// pure-helpers:end",
  ],
  "components/tools/CvFormatChecker.jsx": ["// pure-region-start", "// pure-region-end"],
  "components/tools/WeakWordsChecker.jsx": ["// pure-region-start", "// pure-region-end"],
  "components/tools/GapExplainer.jsx": ["// pure-region-start", "// pure-region-end"],
  "components/tools/ApplicationLetterGenerator.jsx": ["// pure-region-start", "// pure-region-end"],
  "components/tools/LetterFromCvGenerator.jsx": ["// pure-region-start", "// pure-region-end"],
  "components/agent/ThreadSidebar.jsx": [
    "// pure-region-start",
    "// pure-region-end",
  ],
};

/** Slices the marked region out of a component and imports it as a module. */
async function loadRegion(path) {
  const [start, end] = REGIONS[path];
  const source = await readFile(new URL(`../${path}`, import.meta.url), "utf8");
  const from = source.indexOf(start);
  const to = source.indexOf(end);
  assert.ok(from !== -1 && to > from, `${path}: pure region markers missing`);

  // Every top level declaration in the region is exported so the check can
  // reach it without the component file having to export anything.
  const body = source
    .slice(from + start.length, to)
    .replace(/^(function|const|let) /gm, "export $1 ");
  return import(`data:text/javascript,${encodeURIComponent(body)}`);
}

const failures = [];
const check = (name, fn) => {
  try {
    fn();
  } catch (error) {
    failures.push(`${name}: ${error.message}`);
  }
};

// ---------------------------------------------------------------- file names
{
  const source = await readFile(
    new URL("../components/tools/FileNameGenerator.jsx", import.meta.url),
    "utf8"
  );
  const end = source.indexOf("// ---- end of pure logic");
  assert.ok(end > 0, "FileNameGenerator: pure logic marker missing");
  const body = source.slice(0, end).replace(/^import[^\n]*\n/gm, "");
  const { findIssues } = await import(
    `data:text/javascript,${encodeURIComponent(body)}`
  );
  const { sanitizePart, buildFileName, buildPdfFilename } = await import(
    "../utils/pdf-filename.js"
  );

  check("names downloads after the person and the role", () => {
    assert.equal(
      buildPdfFilename("Farirai Masocha", "cv", "Software Engineer"),
      "Farirai-Masocha-Software-Engineer-Resume.pdf"
    );
    assert.equal(
      buildPdfFilename("Farirai Masocha", "cover-letter", "Software Engineer"),
      "Farirai-Masocha-Software-Engineer-Cover-Letter.pdf"
    );
    assert.equal(buildPdfFilename("", "cv"), "Resume.pdf");
  });

  check("strips characters that break uploads", () => {
    assert.equal(
      buildFileName(['Fari/rai:Maso*cha', 'Software "Engineer"']),
      "Fari-rai-Maso-cha-Software-Engineer-Resume.pdf"
    );
  });

  check("keeps the letter when dropping an accent", () => {
    assert.equal(sanitizePart("José Muñoz", "-"), "Jose-Munoz");
  });

  check("collapses whitespace runs to one separator", () => {
    assert.equal(sanitizePart("  Farirai   Masocha  ", "-"), "Farirai-Masocha");
  });

  check("leaves the user's capitalisation alone", () => {
    assert.equal(sanitizePart("van der Berg", "-"), "van-der-Berg");
    assert.equal(sanitizePart("O'Brien", "-"), "OBrien");
    assert.equal(sanitizePart("O\u2019Neill", "-"), "ONeill");
  });

  check("never emits an empty stem", () => {
    assert.equal(buildFileName(["", "   ", "///"]), "Resume.pdf");
  });

  check("caps a very long name and still ends in Resume.pdf", () => {
    const out = buildFileName([("Alexandria ").repeat(20), "Engineer"]);
    assert.ok(out.length < 110, `too long: ${out.length}`);
    assert.ok(out.endsWith("-Resume.pdf"), out);
    assert.ok(!out.includes("--"), out);
  });

  check("honours the underscore convention", () => {
    assert.equal(
      buildFileName(["Farirai Masocha", "Software Engineer"], "_"),
      "Farirai_Masocha_Software_Engineer_Resume.pdf"
    );
  });

  check("flags a version word and an all lowercase name", () => {
    const issues = findIssues({ name: "farirai masocha", role: "Engineer v2" }, false);
    assert.ok(issues.some((i) => i.includes("final, draft and v2")), issues.join(" | "));
    assert.ok(issues.some((i) => i.includes("lowercase")), issues.join(" | "));
  });

  check("says nothing when nothing is typed", () => {
    assert.deepEqual(findIssues({}, false), []);
  });
}

// ------------------------------------------------------------------- bullets
{
  const { rewriteBullet, diagnoseBullet, tailoringTerms } = await loadRegion(
    "components/tools/BulletRewriter.jsx"
  );

  check("replaces a duty opener with an action verb", () => {
    const { variants, opener } = rewriteBullet("Managed customer support tickets.");
    assert.equal(opener, "managed");
    assert.equal(variants.length, 3);
    variants.forEach((v) => {
      assert.ok(!/^Managed\b/i.test(v), `still opens with Managed: ${v}`);
      assert.ok(/\[/.test(v), `no metric slot: ${v}`);
    });
  });

  check("gives three genuinely different rewrites", () => {
    const { variants } = rewriteBullet("Responsible for the payments service.");
    assert.equal(new Set(variants).size, 3, variants.join(" | "));
  });

  check("is deterministic for the same input", () => {
    const a = rewriteBullet("Helped with social media campaigns.");
    const b = rewriteBullet("Helped with social media campaigns.");
    assert.deepEqual(a.variants, b.variants);
  });

  check("keeps a bullet that already opens with an action verb", () => {
    const { opener } = rewriteBullet("Rebuilt the billing pipeline.");
    assert.equal(opener, null);
  });

  check("flags a missing number and clears one that is present", () => {
    const weak = diagnoseBullet("Managed customer support tickets.");
    assert.ok(weak.some((n) => n.tone === "warn" && n.text.includes("No number")));
    const strong = diagnoseBullet("Resolved 80 tickets a week.");
    assert.ok(strong.some((n) => n.tone === "ok" && n.text.includes("Has a number")));
  });

  check("flags a pronoun and a vague word", () => {
    const notes = diagnoseBullet("I managed various customer accounts.");
    assert.ok(notes.some((n) => n.text.includes('"I"')), notes.map((n) => n.text).join(" | "));
    assert.ok(notes.some((n) => n.text.includes("various")));
  });

  check("suggests only posting terms the bullet is missing", () => {
    const job =
      "Support Specialist. Own the Zendesk queue and resolve customer tickets. " +
      "Zendesk experience and clear written communication required. Zendesk is our core tool.";
    const terms = tailoringTerms("Managed customer support tickets.", job);
    assert.ok(terms.includes("zendesk"), terms.join(", "));
    assert.ok(!terms.includes("tickets"), terms.join(", "));
  });

  check("suggests nothing without a posting", () => {
    assert.deepEqual(tailoringTerms("Managed tickets.", ""), []);
  });
}

// ----------------------------------------------------------------- headlines
{
  const { extractRoleTitle, generateHeadlines, findYearsOfExperience, preferredCasing } =
    await loadRegion("components/tools/HeadlineGenerator.jsx");

  check("headline casing keeps lowercase brands and title-cases words", () => {
    assert.equal(preferredCasing("dbt", "Use dbt and Snowflake."), "dbt");
    assert.equal(preferredCasing("dashboards", "Build dashboards."), "Dashboards");
    assert.equal(preferredCasing("sql", "Write SQL."), "SQL");
  });

  const JOB = `Senior Backend Engineer. We are hiring a Senior Backend Engineer to
    own our payments platform. You will write Go, run services on Kubernetes, and
    design payments APIs. Kubernetes and Go experience essential. Payments domain
    knowledge preferred. The Senior Backend Engineer reports to the platform lead.`;

  check("pulls the role title out of the posting", () => {
    const { title } = extractRoleTitle(JOB);
    assert.match(title, /Backend Engineer/i);
  });

  check("says so rather than guessing when there is no title", () => {
    const { confident } = extractRoleTitle("We are looking for someone great. Apply today.");
    assert.equal(confident, false);
  });

  check("reads years of experience only when the CV states them", () => {
    assert.equal(findYearsOfExperience("7 years of backend experience", 2026)?.years, 7);
    assert.equal(findYearsOfExperience("Backend engineer at Acme", 2026), null);
  });

  check("never claims a skill the CV does not evidence", () => {
    const cv = "Backend engineer. Built services in Go. Ran deployments on Kubernetes.";
    const { headlines } = generateHeadlines(JOB, cv, 2026);
    assert.ok(headlines.length > 0);
    headlines.forEach(({ text }) => {
      assert.ok(!/payments/i.test(text), `claims payments, absent from the CV: ${text}`);
    });
  });

  check("gives five distinct shapes", () => {
    const cv = "Senior backend engineer with 7 years of experience in Go, Kubernetes and payments.";
    const { headlines } = generateHeadlines(JOB, cv, 2026);
    assert.equal(new Set(headlines.map((h) => h.text)).size, headlines.length);
  });

  check("is deterministic for the same input", () => {
    const cv = "Backend engineer. Go, Kubernetes, payments.";
    const a = generateHeadlines(JOB, cv, 2026).headlines.map((h) => h.text);
    const b = generateHeadlines(JOB, cv, 2026).headlines.map((h) => h.text);
    assert.deepEqual(a, b);
  });
}

// ---------------------------------------------------------------- summaries
{
  const { generateSummaries, findResultLines } = await import("../lib/summary-helpers.js");

  const JOB = `Senior Data Analyst
We are hiring a Senior Data Analyst to join our fintech team.
You will build dashboards in Tableau, write SQL, and model data in Python.
Experience with SQL, Tableau and Python is essential. Stakeholder reporting matters.
The Senior Data Analyst reports to the Head of Data.`;

  const CV = `Jane Doe
Data Analyst, Acme Payments (fintech), 2018 to present
Built Tableau dashboards used by 40 managers across the business.
Cut monthly reporting time by 35% by automating SQL extracts in Python.
Email jane@example.com, phone +44 7700 900123`;

  const out = generateSummaries(JOB, CV, 2026);

  check("summary takes the role title from the posting", () => {
    assert.equal(out.title, "Senior Data Analyst");
    assert.equal(out.titleSource, "posting");
  });

  check("summary only claims skills found in both documents", () => {
    const cvLower = CV.toLowerCase();
    for (const { term } of out.matched) {
      for (const word of term.split(" ")) {
        assert.ok(cvLower.includes(word.slice(0, 4)), `${term} not in CV`);
      }
    }
    for (const summary of out.summaries) {
      for (const { label } of out.missing) {
        assert.ok(!summary.text.includes(label), `${label} leaked into a summary`);
      }
    }
  });

  check("summary picks a CV line with an impact number", () => {
    assert.equal(
      out.result,
      "Cut monthly reporting time by 35% by automating SQL extracts in Python."
    );
    assert.ok(out.summaries.every((summary) => !summary.hasSlot));
  });

  check("a date alone does not count as a result", () => {
    assert.deepEqual(
      findResultLines("Worked at Acme from March 2019 to June 2022 as an analyst."),
      []
    );
  });

  check("contact lines are never picked as a result", () => {
    assert.deepEqual(findResultLines("Call me on +44 7700 900123 or write to me any time."), []);
  });

  check("no number in the CV leaves a visible slot", () => {
    const plain = generateSummaries(
      JOB,
      "Data Analyst at Acme. Work with SQL and Tableau every day on reporting.",
      2026
    );
    assert.equal(plain.result, null);
    assert.ok(plain.summaries.length > 0);
    assert.ok(plain.summaries.every((summary) => summary.hasSlot));
  });

  check("three distinct summaries come back", () => {
    assert.equal(out.summaries.length, 3);
    assert.equal(new Set(out.summaries.map((s) => s.text)).size, 3);
  });
}

// ------------------------------------------------------------ LinkedIn links
// Add "components/tools/LinkedInUrlFormatter.jsx": ["// pure-helpers:start", "// pure-helpers:end"] to REGIONS.
{
  const { parseLinkedInUrl, formatLinks, findLinkIssues } = await loadRegion(
    "components/tools/LinkedInUrlFormatter.jsx"
  );

  check("strips tracking, country prefix and trailing slash", () => {
    const parsed = parseLinkedInUrl("https://za.linkedin.com/in/Jane-Doe/?originalSubdomain=za");
    assert.equal(parsed.handle, "Jane-Doe");
    assert.equal(formatLinks(parsed.handle).short, "linkedin.com/in/jane-doe");
    assert.equal(formatLinks(parsed.handle).full, "https://www.linkedin.com/in/jane-doe");
  });

  check("accepts a bare domain, mobile host, locale path and /in/ paste", () => {
    assert.equal(parseLinkedInUrl("linkedin.com/in/jdoe").handle, "jdoe");
    assert.equal(parseLinkedInUrl("m.linkedin.com/in/jdoe").handle, "jdoe");
    assert.equal(parseLinkedInUrl("www.linkedin.com/in/jdoe/en").handle, "jdoe");
    assert.equal(parseLinkedInUrl("/in/jdoe").handle, "jdoe");
    assert.equal(parseLinkedInUrl("jdoe").handle, "jdoe");
  });

  check("rejects pages that are not a profile", () => {
    assert.ok(parseLinkedInUrl("https://www.linkedin.com/company/acme").error);
    assert.ok(parseLinkedInUrl("https://www.linkedin.com/posts/jdoe_activity-1").error);
    assert.ok(parseLinkedInUrl("https://github.com/jdoe").error);
    assert.ok(parseLinkedInUrl("https://www.linkedin.com/in/").error);
    assert.ok(parseLinkedInUrl("https://evil-linkedin.com/in/jdoe").error);
  });

  check("flags LinkedIn's auto suffix but not a plain name", () => {
    assert.equal(findLinkIssues("jane-doe-4b2a19c3").length, 1);
    assert.equal(findLinkIssues("jane-doe-12345678").length, 1);
    assert.equal(findLinkIssues("jane-doe").length, 0);
    assert.equal(findLinkIssues("jane-doe-dev").length, 0);
  });

  check("flags characters outside letters, numbers and hyphens", () => {
    const parsed = parseLinkedInUrl("https://www.linkedin.com/in/jos%C3%A9-mu%C3%B1oz");
    assert.equal(parsed.handle, "josé-muñoz");
    assert.ok(findLinkIssues(parsed.handle).length >= 1);
  });

  check("empty input is not an error message", () => {
    assert.equal(parseLinkedInUrl("   ").error, "");
  });
}

// -------------------------------------------------------------------- duties
{
  const { splitDuties, dutyToBullet, dutiesToBullets, pastTense } = await loadRegion(
    "components/tools/DutiesToBullets.jsx"
  );

  check("splits lines, bullets, numbers and semicolons into duties", () => {
    const duties = splitDuties(
      "• Manage the support inbox\n1. Handle refund requests daily\n- Maintain the help centre; Train new starters on tools"
    );
    assert.deepEqual(duties, [
      "Manage the support inbox",
      "Handle refund requests daily",
      "Maintain the help centre",
      "Train new starters on tools",
    ]);
  });

  check("drops fragments and duplicates", () => {
    assert.deepEqual(splitDuties("Duties\nManage the inbox daily\nmanage the inbox daily"), [
      "Manage the inbox daily",
    ]);
  });

  check("removes weak openers and leads with a past tense verb", () => {
    ["Responsible for managing the customer support inbox", "Tasked with preparing month end reports", "Assisted with onboarding new customers", "Duties included stock control and ordering"].forEach((duty) => {
      const { bullet } = dutyToBullet(duty);
      assert.ok(!/^(responsible|tasked|assisted|duties|managing|preparing|onboarding)/i.test(bullet), bullet);
      assert.match(bullet, /^[A-Z][a-z]+(ed|led|ran|ove|ew|ilt|ght|ut)?\b/, bullet);
    });
  });

  check("puts an advert duty into the past tense", () => {
    assert.match(dutyToBullet("You will develop and maintain internal dashboards").bullet, /^Developed and maintained internal dashboards/);
    const gerund = dutyToBullet("Responsible for managing the sales report and preparing invoices").bullet;
    assert.ok(gerund.includes("and prepared invoices") && !gerund.includes("preparing"), gerund);
    for (const [duty, want] of [
      ["Responsible for managing the monthly sales report and talking to suppliers", "and talked to suppliers"],
      ["Managing the front desk and greeting visitors", "and greeted visitors"],
      ["Running the shop floor and dealing with complaints", "and dealt with complaints"],
      ["Handling stock and travelling to branches", "and travelled to branches"],
      ["Managing the office and filing all invoices", "and filed all invoices"],
      ["Running the till and wrapping the orders", "and wrapped the orders"],
      ["Running the till and pricing new stock", "and priced new stock"],
      ["Running the ward and training new staff", "and trained new staff"],
      ["Managing the budget and planning the rota", "and planned the rota"],
    ]) {
      const b = dutyToBullet(duty).bullet;
      assert.ok(b.includes(want), b);
    }
    // A noun after "and" is left alone.
    const noun = dutyToBullet("Responsible for onboarding and training materials").bullet;
    assert.ok(noun.includes("training materials"), noun);
    assert.match(dutyToBullet("Monitor satisfaction scores and prepare weekly reports").bullet, /^Monitored satisfaction scores and prepared weekly reports/);
  });

  check("keeps the partner in a work with duty", () => {
    assert.match(dutyToBullet("Work with the product team to report bugs").bullet, /^Partnered with the product team/);
  });

  check("marks a slot for the number and never invents one", () => {
    const { bullet, note } = dutyToBullet("Handle refunds and billing questions from customers");
    assert.ok(/\[[^\]]+\]/.test(bullet), bullet);
    assert.ok(!/\d/.test(bullet), `invented a number: ${bullet}`);
    assert.ok(note.length > 10);
  });

  check("does not repeat a swapped verb across one list", () => {
    const verbs = dutiesToBullets(
      "Responsible for the budget\nResponsible for the roadmap\nResponsible for vendor contracts\nResponsible for the hiring plan"
    ).map((b) => b.verb);
    assert.equal(new Set(verbs).size, verbs.length, verbs.join(", "));
  });

  check("is deterministic for the same input", () => {
    const text = "Manage the support queue\nMaintain the help centre";
    assert.deepEqual(dutiesToBullets(text), dutiesToBullets(text));
  });

  check("forms regular and irregular past tenses", () => {
    assert.equal(pastTense("prepare"), "prepared");
    assert.equal(pastTense("plan"), "planned");
    assert.equal(pastTense("lead"), "led");
    assert.equal(pastTense("identify"), "identified");
  });
}

// ------------------------------------------------------------ cv format
{
  const { checkCvFormat } = await loadRegion("components/tools/CvFormatChecker.jsx");
  const cv = "Thandi Nkosi\nthandi@example.com\nID number: 9001015009087\nMarital status: Single\nCareer objective: to grow\nReferences available on request";
  const ids = (country) => checkCvFormat(cv, country).checks.filter((c) => !c.ok).map((c) => c.id);

  check("flags the SA ID number, marital status, objective and references line", () => {
    const failed = ids("za");
    for (const id of ["id", "personal", "objective", "references"]) assert.ok(failed.includes(id), failed.join(","));
    assert.ok(!failed.includes("email"), "email was found");
  });

  check("asks Nigerian CVs for NYSC status", () => {
    assert.ok(ids("ng").includes("nysc"));
    assert.ok(!checkCvFormat(cv + "\nNYSC: completed 2021", "ng").checks.find((c) => c.id === "nysc").ok === false);
  });

  check("flags the ID number on Kenyan CVs, and only there", () => {
    assert.ok(ids("ke").includes("id"));
    assert.ok(checkCvFormat("Wanjiru Kamau\nwanjiru@example.com", "ke").checks.find((c) => c.id === "id").ok);
    assert.ok(!checkCvFormat(cv, "ke").checks.find((c) => c.id === "personal").fix.includes("state of origin"));
  });

  check("flags the Zimbabwean national ID number", () => {
    assert.equal(checkCvFormat("Tendai Moyo\ntendai@example.com\n63-123456A42", "zw").checks.find((c) => c.id === "id").ok, false);
    assert.equal(checkCvFormat("Tendai Moyo\ntendai@example.com\n+263 77 123 4567", "zw").checks.find((c) => c.id === "id").ok, true);
  });

  check("asks Polish CVs for a RODO clause", () => {
    assert.equal(checkCvFormat("Anna Nowak\nanna@example.com", "pl").checks.find((c) => c.id === "rodo").ok, false);
    assert.equal(checkCvFormat("Anna Nowak\nanna@example.com\nWyrażam zgodę na przetwarzanie moich danych osobowych (RODO).", "pl").checks.find((c) => c.id === "rodo").ok, true);
    assert.ok(!checkCvFormat(cv, "za").checks.some((c) => c.id === "rodo"));
  });

  check("asks German CVs for month and year dates", () => {
    assert.equal(checkCvFormat("Jonas Weber\njonas@example.com\nAnalyst, 2019 to 2023", "de").checks.find((c) => c.id === "dates").ok, false);
    assert.equal(checkCvFormat("Jonas Weber\njonas@example.com\n03/2019 to 08/2023 Analyst", "de").checks.find((c) => c.id === "dates").ok, true);
    assert.equal(checkCvFormat("Jonas Weber\njonas@example.com\nMärz 2019 bis August 2023", "de").checks.find((c) => c.id === "dates").ok, true);
    assert.ok(!checkCvFormat(cv, "za").checks.some((c) => c.id === "dates"));
  });

  check("flags long CVs by page estimate", () => {
    const long = "word ".repeat(1400);
    assert.equal(checkCvFormat(long, "us").checks.find((c) => c.id === "length").ok, false);
    const other = checkCvFormat(cv + "\nMarital status: married", "other").checks;
    assert.equal(other.find((c) => c.id === "personal").ok, false);
    assert.ok(!other.some((c) => ["id", "nysc"].includes(c.id)));
  });
}

// ------------------------------------------------------------ weak words
{
  const { findWeakWords } = await loadRegion("components/tools/WeakWordsChecker.jsx");

  check("finds duty phrases and merges spelling variants", () => {
    const { found } = findWeakWords("Responsible for payroll.\nA hard-working and hardworking team player.");
    const phrases = found.map((f) => f.phrase);
    assert.ok(phrases.includes("responsible for"), phrases.join(","));
    assert.equal(found.filter((f) => f.fix.startsWith("Show it: a deadline")).length, 1);
    assert.equal(found.find((f) => f.phrase === "hard-working").count, 2);
  });

  check("does not match inside other words", () => {
    assert.equal(findWeakWords("Etcetera is fine, dynamically too").found.length, 0);
  });

  check("counts lines with numbers", () => {
    const r = findWeakWords("Cut costs by 20 percent across three regional offices\nManaged the regional sales team across five offices");
    assert.equal(r.lines, 2);
    assert.equal(r.withNumbers, 1);
  });
}

// ------------------------------------------------------------ gap explainer
{
  const { explainGap, monthsBetween } = await loadRegion("components/tools/GapExplainer.jsx");

  check("counts months and rejects reversed dates", () => {
    assert.equal(monthsBetween("2024-03", "2025-01"), 10);
    assert.equal(monthsBetween("2025-01", "2024-03"), null);
  });

  check("builds the CV line with dates and what you did", () => {
    const r = explainGap({ reason: "study", from: "2024-03", to: "2025-01", did: "completed a data course." });
    assert.equal(r.cv, "Mar 2024 to Jan 2025. Full-time study. Completed a data course.");
    assert.ok(r.answer.endsWith("I also completed a data course."), r.answer);
    assert.equal(r.short, false);
  });

  check("says short gaps may not need explaining", () => {
    assert.equal(explainGap({ reason: "travel", from: "2024-03", to: "2024-04" }).short, true);
  });
}

// ------------------------------------------------------ application letter
{
  const { buildLetter } = await loadRegion("components/tools/ApplicationLetterGenerator.jsx");
  const base = { name: "Tendai Moyo", role: "Accounts Assistant", company: "Swift Freight", background: "an AP clerk." };

  check("waits for the required fields", () => {
    assert.equal(buildLetter({ ...base, company: " " }), null);
  });

  check("writes a minimal letter with no empty paragraphs", () => {
    assert.equal(
      buildLetter(base),
      "Dear Hiring Manager,\n\nI am applying for the Accounts Assistant role. I am an AP clerk.\n\nMy CV is attached. I would welcome the chance to discuss the role.\n\nKind regards,\nTendai Moyo"
    );
  });

  check("keeps evidence only when both halves are filled, and signs off to a name", () => {
    const l = buildLetter({ ...base, recipient: "Ms Dube", req1: "Excel", proof1: "I built our tracker", req2: "SAP" });
    assert.ok(l.startsWith("Dear Ms Dube,"), l);
    assert.ok(l.includes("Your posting asks for Excel. I built our tracker."), l);
    assert.ok(!l.includes("SAP"), l);
    assert.ok(l.includes("Yours sincerely,\nTendai Moyo"), l);
  });
}

// ------------------------------------------------------------ agent threads
{
  const { threadListView } = await loadRegion("components/agent/ThreadSidebar.jsx");
  const view = (over) =>
    threadListView({ sessionLoading: false, isPremium: true, isLoading: false, count: 0, ...over });

  check("free users get the upgrade state, not a crash on a 402", () => {
    // The 402 leaves no threads and no loading flag. That must never reach .map.
    assert.equal(view({ isPremium: false }), "upgrade");
  });

  check("waits for the session before deciding", () => {
    assert.equal(view({ sessionLoading: true, isPremium: false }), "loading");
  });

  check("a failed or empty query for Pro shows the empty state", () => {
    assert.equal(view({}), "empty");
    assert.equal(view({ isLoading: true }), "loading");
    assert.equal(view({ count: 2 }), "list");
  });
}

// ------------------------------------------------------- linkedin profile
{
  const { checkProfile } = await import("../lib/linkedin-check.js");
  const JOB = `Data Analyst. You will build dashboards in Tableau and write SQL.
    SQL is used daily. Tableau dashboards for finance. Python is a plus. SQL and Tableau.`;

  check("finds terms per section and flags headline candidates", () => {
    const r = checkProfile(JOB, { headline: "Data Analyst", about: "I write SQL every day.", skills: "Tableau" });
    const sql = r.terms.find((t) => t.term === "sql");
    assert.equal(sql.found.about, true);
    assert.equal(sql.found.headline, false);
    assert.ok(r.forHeadline.includes("sql"));
    assert.ok(r.missing.includes("python"));
    assert.ok(r.score > 0 && r.score < 100);
  });
}

{
  const { buildLetters } = await loadRegion("components/tools/LetterFromCvGenerator.jsx");

  check("application letter names the role, company and a CV result", () => {
    const [full, short] = buildLetters({
      title: "Data Analyst",
      company: "Acme",
      name: "Ann Lee",
      years: 5,
      skills: ["SQL", "Tableau"],
      results: ["Cut report time by 40%.", "Built 12 dashboards."],
    });
    assert.ok(full.text.includes("the Data Analyst position at Acme."), full.text);
    assert.ok(full.text.includes("I use SQL and Tableau"), full.text);
    assert.ok(full.text.includes("Cut report time by 40%."));
    assert.ok(full.text.includes("Built 12 dashboards."));
    assert.ok(!short.text.includes("Built 12 dashboards."));
    assert.ok(full.text.endsWith("Ann Lee"));
  });

  check("application letter leaves a slot instead of inventing a result", () => {
    const [full] = buildLetters({ title: "Nurse", company: "", name: "", years: null, skills: [], results: [] });
    assert.ok(full.text.includes("[Add one result"), full.text);
    assert.ok(full.text.includes("the Nurse position."));
    assert.ok(full.text.includes("help your team"));
    assert.ok(full.text.endsWith("[Your name]"));
  });
}

{
  const { companyWords, extractTerms } = await import("../lib/keywords.js");

  check("keeps the company name, filler and numbers out of a posting's keywords", () => {
    const job = "Senior Data Analyst\nAcme Retail is hiring a Senior Data Analyst. Write SQL and build Tableau dashboards. 4+ years SQL. Reports to the Head of Data.";
    assert.deepEqual([...companyWords(job)].filter((w) => !w.endsWith("-based")), ["acme", "retail"]);
    const terms = extractTerms(job, 20).map((t) => t.term);
    for (const noise of ["acme", "hiring", "write", "4+", "reports", "head", "senior data"]) assert.ok(!terms.includes(noise), noise);
    for (const keep of ["data analyst", "sql", "tableau"]) assert.ok(terms.includes(keep), keep);
    const placed = "Software Engineer. Location: Cape Town. Join our team in London. Work with clients in South Africa. Must know Go, Kubernetes and Java.";
    const placedTerms = extractTerms(placed, 20).map((t) => t.term);
    for (const place of ["cape", "town", "london", "south", "africa", "location"]) assert.ok(!placedTerms.includes(place), place);
    for (const keep of ["go", "kubernetes", "java"]) assert.ok(placedTerms.includes(keep), keep);
    const unmarked = extractTerms("Accountant. Work with clients in Durban and Nairobi. Know Excel, Sage and IFRS.", 12).map((t) => t.term);
    for (const place of ["durban", "nairobi"]) assert.ok(!unmarked.includes(place), place);
    for (const keep of ["excel", "sage", "ifrs"]) assert.ok(unmarked.includes(keep), keep);
    const towns = extractTerms("Sales Rep. Visit clients in Polokwane, Tzaneen and Mokopane. A Gweru-based team. Travel to Kitwe monthly. Experience in Sage and Pastel. Know Salesforce.", 20).map((t) => t.term);
    for (const place of ["polokwane", "tzaneen", "mokopane", "gweru", "gweru-based", "kitwe"]) assert.ok(!towns.includes(place), place);
    for (const keep of ["sage", "pastel", "salesforce"]) assert.ok(towns.includes(keep), keep);
    // A title on the line above never joins the company name.
    assert.ok(!companyWords(job).has("analyst"));
  });

  check("reads accented words and drops filler in Spanish, French, German and Portuguese postings", () => {
    const postings = {
      es: ["Buscamos un analista con experiencia en gestión de proyectos y análisis de datos. Gestión de proyectos con Excel y SQL.", ["gestión", "análisis", "excel", "sql"]],
      fr: ["Nous recherchons un comptable. Expérience de la comptabilité générale et de la paie avec Sage. Comptabilité générale exigée.", ["comptabilité", "paie", "sage"]],
      de: ["Wir suchen eine Fachkraft für Buchhaltung mit Erfahrung in DATEV und SAP. Kenntnisse der Buchhaltung und Lohnabrechnung. Sehr gute Excel-Kenntnisse.", ["buchhaltung", "datev", "sap", "lohnabrechnung"]],
      pt: ["Procuramos um analista com experiência em análise de dados e SQL. Conhecimento de Power BI e análise de dados.", ["análise", "sql", "power"]],
    };
    const filler = ["de", "la", "en", "con", "un", "et", "des", "und", "mit", "für", "sehr", "gute", "em", "com", "experiencia", "expérience", "erfahrung", "experiência"];
    for (const [lang, [text, keep]] of Object.entries(postings)) {
      const terms = extractTerms(text, 20).map((t) => t.term);
      for (const word of filler) assert.ok(!terms.includes(word), `${lang}: ${word}`);
      for (const word of keep) assert.ok(terms.some((t) => t.split(" ").includes(word)), `${lang}: ${word} in ${terms}`);
    }
  });

  check("cuts a Chinese posting into words and leaves C++ and Node.js whole", () => {
    const job = "高级数据分析师。负责使用SQL和Python进行数据分析,搭建Tableau数据看板。要求熟悉SQL,具有三年以上数据分析经验。使用C++和Node.js开发。";
    const terms = extractTerms(job, 20).map((t) => t.term);
    for (const keep of ["数据 分析", "sql", "python", "tableau", "c++", "node.js"]) assert.ok(terms.includes(keep), `${keep} in ${terms}`);
    for (const filler of ["负责", "要求", "熟悉", "经验", "使用"]) assert.ok(!terms.includes(filler), filler);
  });
}

// ------------------------------------- job-in-hand tools (intro, questions, ghost)
{
  const { buildIntroAnswer, SLOT_RESULT } = await import("../lib/intro-answer.js");
  const { generateInterviewerQuestions } = await import("../lib/interviewer-questions.js");
  const { checkGhostJob } = await import("../lib/ghost-job.js");

  const JOB = `Senior Data Analyst
We are hiring a Senior Data Analyst for our fintech team. This is a hybrid role.
You will build dashboards in Tableau, write SQL, and model data in Python.
Experience with SQL, Tableau and Python is essential.
The Senior Data Analyst reports to the Head of Data. Salary: $90,000.`;
  const CV = `Jane Doe
Data Analyst, Acme Payments (fintech), 2018 to present
Built Tableau dashboards used by 40 managers across the business.
Cut monthly reporting time by 35% by automating SQL extracts in Python.`;
  const NOW = Date.parse("2026-12-02");

  check("intro answer takes the title from the CV, not the name line", () => {
    const out = buildIntroAnswer(JOB, CV, 2026);
    assert.match(out.intro[0].text, /^I'm a Data Analyst with 8\+ years/);
    assert.equal(out.intro[1].text, "A result I'm proud of: I cut monthly reporting time by 35% by automating SQL extracts in Python.");
    assert.equal(out.slots, 0);
  });

  check("intro answer leaves a slot instead of inventing a result", () => {
    const out = buildIntroAnswer(JOB, "Jane Doe\nData Analyst\nTableau and SQL reporting.", 2026);
    assert.equal(out.intro[1].text, SLOT_RESULT);
  });

  check("interviewer questions cite the posting sentence that raised them", () => {
    const { questions } = generateInterviewerQuestions(JOB, 2026);
    const ids = questions.map((q) => q.id);
    assert.ok(ids.includes("remote") && ids.includes("manager"));
    assert.ok(!ids.includes("pay"), "posting names a salary");
    assert.equal(questions.find((q) => q.id === "remote").source, "This is a hybrid role.");
  });

  check("ghost check flags an old, closed or talent pool posting", () => {
    assert.equal(checkGhostJob(`${JOB}\nPosted 45 days ago`, NOW).verdict.level, "red");
    assert.ok(checkGhostJob(`${JOB}\nNo longer accepting applications`, NOW).closed);
    assert.ok(checkGhostJob(`${JOB}\nClosing date: 1 March 2026`, NOW).closed);
    assert.equal(checkGhostJob(`${JOB}\nJoin our talent pool`, NOW).verdict.level, "red");
  });

  const LONG = `${JOB}\n${"You will own reporting for the payments team. ".repeat(20)}`;

  check("ghost check passes a fresh posting with pay and detail", () => {
    assert.equal(checkGhostJob(`${LONG}\nPosted 3 days ago`, NOW).verdict.level, "green");
  });

  check("ghost check needs two signs before it warns in red", () => {
    // One weak sign alone is amber.
    assert.equal(checkGhostJob(`${LONG}\nPosted 45 days ago`, NOW).verdict.level, "amber");
    assert.equal(checkGhostJob(`${LONG}\nJoin our talent pool`, NOW).verdict.level, "amber");
    // Two together are red.
    assert.equal(checkGhostJob(`${LONG}\nPosted 45 days ago. Join our talent pool`, NOW).verdict.level, "red");
    // A closed notice settles it alone.
    assert.equal(checkGhostJob(`${LONG}\nNo longer accepting applications`, NOW).verdict.level, "red");
  });

  check("ghost check uses the employer's board", () => {
    const at = (status, extra = {}) => ({ status, source: "greenhouse", firstPublished: null, ...extra });
    const gone = checkGhostJob(LONG, NOW, at("gone"));
    assert.equal(gone.verdict.level, "red");
    assert.ok(gone.closed);
    // Still listed: an old posting is worth a look, not a stop.
    const old = checkGhostJob(`${LONG}\nPosted 45 days ago`, NOW, at("listed"));
    assert.equal(old.verdict.level, "green");
    assert.deepEqual(old.signals.map((s) => [s.id, s.level]), [["listed", "green"], ["age", "amber"]]);
    // The board's date fills in when the posting gives none.
    const dated = checkGhostJob(LONG, NOW, at("listed", { firstPublished: "2026-10-01T00:00:00Z" }));
    assert.equal(dated.signals.find((s) => s.id === "age").title, "Posted about 62 days ago");
    // Unknown and unlisted never close a posting.
    assert.equal(checkGhostJob(LONG, NOW, at("unknown")).signals.length, 0);
    assert.ok(!checkGhostJob(LONG, NOW, { status: "unlisted", source: "ashby" }).closed);
  });

  const { boardRequest, readBoardReply } = await import("../lib/job-board-check.js");

  check("board check reads Greenhouse, Lever and Ashby links", () => {
    const gh = boardRequest("https://boards.greenhouse.io/acme/jobs/4012345?gh_src=x");
    assert.equal(gh.feedUrl, "https://boards-api.greenhouse.io/v1/boards/acme/jobs/4012345");
    const id = "7458d4e9-da2e-47bd-98cb-adfda43d42b2";
    assert.equal(boardRequest(`https://jobs.lever.co/acme/${id}/apply`).feedUrl, `https://api.lever.co/v0/postings/acme/${id}`);
    const ashby = boardRequest(`https://jobs.ashbyhq.com/acme/${id}`);
    assert.equal(ashby.feedUrl, "https://api.ashbyhq.com/posting-api/job-board/acme");
    assert.equal(boardRequest("https://example.com/jobs/1"), null);
    assert.equal(boardRequest("https://jobs.lever.co/acme/not-a-job-id"), null);

    assert.equal(readBoardReply(gh, 404, null).status, "gone");
    assert.equal(readBoardReply(gh, 500, null).status, "unknown");
    assert.equal(readBoardReply(gh, 200, { first_published: "2026-09-18T13:27:51-04:00" }).firstPublished, "2026-09-18T17:27:51.000Z");
    assert.equal(readBoardReply(ashby, 200, { jobs: [{ id, publishedAt: "2026-11-01T00:00:00Z" }] }).status, "listed");
    assert.equal(readBoardReply(ashby, 200, { jobs: [] }).status, "unlisted");
    assert.equal(readBoardReply(ashby, 404, null).status, "unknown");
  });
}

if (failures.length) {
  console.error(`\n${failures.length} check(s) failed:\n`);
  failures.forEach((f) => console.error(`  x ${f}`));
  process.exit(1);
}
console.log("All free tool checks passed.");
