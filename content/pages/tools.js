import { PRICING } from "@/lib/pricing";
// Tool + optimiser landing pages.

export const atsResumeChecker = {
  slug: "ats-resume-checker",
  seoTitle: "Free ATS Resume Checker: No Login, No Sign Up",
  description:
    "Free ATS resume checker. No login, no sign up. Upload your CV, paste a job description and get your ATS match score. It runs in your browser. No limit.",
  keywords: [
    "ats resume checker",
    "free ats resume checker",
    "ats resume checker free online without login",
    "ats checker no login",
    "ats score checker free without login",
    "ats resume checker with job description free",
    "ats resume",
    "resume checker",
    "ats scanner",
    "check resume against job description",
    "resume keyword scanner",
  ],
  eyebrow: "Free tool",
  breadcrumbName: "ATS resume checker",
  h1: "Free ATS resume checker: no login, no sign up",
  lede:
    "It's free, with no login, no sign up and no subscription. The check runs in your browser. Upload your CV and paste a job description. You see your ATS match score and the terms the posting expects that your CV never mentions.",
  // The checker is free; downloading the tailored PDF is a separate paid step.
  ctas: [
    { label: "See how CV tailoring works", href: "/tailor-cv-from-job-link" },
    { label: "Read the ATS guide", href: "/blog/ats-resume-guide", variant: "secondary" },
  ],
  tool: "match",
  howTo: {
    name: "How to check your resume against an ATS",
    description:
      "Score your CV against a specific job posting and find the required keywords it is missing.",
    steps: [
      {
        name: "Paste the job description",
        text: "Copy the full text of the posting you are applying to and paste it into the job description box.",
      },
      {
        name: "Upload your CV",
        text: "Drop the PDF. We pull the text out so you do not have to copy it. If the extracted text is out of order, your layout will scramble in a real ATS too.",
      },
      {
        name: "Read the score and the gaps",
        text: "The checker returns a weighted keyword match score, the terms the posting leans on that your CV never mentions, and up to four fixes to make first. Add the terms you can honestly evidence.",
      },
    ],
  },
  faqs: [
    {
      q: "What is an ATS resume checker?",
      a: "An ATS resume checker compares your CV against a specific job description and reports how much of the posting's important vocabulary your CV actually contains. It is a diagnostic: it shows you the gap between what the employer asked for and what your CV says.",
    },
    {
      q: "Do I need to sign up to use the ATS checker?",
      a: "No. There is no login and no sign up. Upload your CV, paste a job description and you get your score on this page. Tailoring a CV requires an account; downloading the tailored PDF requires a paid plan.",
    },
    {
      q: "Can I check resume keywords without a subscription?",
      a: "Yes. This checker needs no subscription and no account, and you can run as many checks as you like. It shows your match score and the keywords your CV is missing. You only pay to download a CV we tailored for you.",
    },
    {
      q: "Is this ATS checker really free?",
      a: "Yes. The whole check runs in your browser using JavaScript on the page, so there is no account and no limit on how many checks you run.",
    },
    {
      q: "Does my CV get uploaded or stored anywhere?",
      a: "The PDF is read in this tab. The file is never sent to a server, and nothing is stored. Close the tab and it is gone.",
    },
    {
      q: "What is a good ATS match score?",
      a: "As a rule of thumb, 75% and above means you are covering the posting's core vocabulary, 50 to 75% means a tailoring pass is worth the twenty minutes, and below 50% usually means either your CV is generic or the role is a genuine stretch. Treat it as a signal, not a grade. On this checker the median first score is 59%.",
    },
    {
      q: "Can ChatGPT check my resume for ATS?",
      a: "It can list keywords if you paste in your CV and the posting, but it can give a different answer each time you ask. This checker scores the text pulled from your actual file with fixed rules, so the same CV and posting always get the same score, and you can rerun it after each edit to see what changed.",
    },
    {
      q: "What file types can I check?",
      a: "Upload a PDF or a plain text file. If your CV is a Word document, save it as a PDF first. You can paste the text instead if the file will not read.",
    },
    {
      q: "Should I add every missing keyword to my resume?",
      a: "Only the ones you can honestly evidence. Add each one inside a bullet that shows you used it and what happened, not as another entry in a skills list. Claiming tools you have never used simply moves the rejection to the interview.",
    },
    {
      q: "Why does my CV score badly when I am qualified for the role?",
      a: "Usually one of three reasons: you describe the same work in different words than the posting does, you spell out an acronym the posting abbreviates (or the reverse), or your most relevant evidence sits in an older role further down the page. All three are fixed by tailoring rather than by adding experience.",
    },
    {
      q: "Does a high score guarantee an interview?",
      a: "No. Keyword coverage gets your CV surfaced in a recruiter's search; the bullets are what earn the call. Once the score looks healthy, spend your remaining effort making sure each bullet has a specific action and a number attached.",
    },
  ],
  blocks: [
    // Numbers from PostHog ats_check_completed events, mode "match", bots excluded,
    // 16 Sep to 30 Dec 2026. Only the score and term counts are sent, never the CV.
    // ponytail: hand-copied snapshot. Rerun the query and update the date to refresh.
    { h2: "What CVs score on this checker" },
    {
      p: "From 16 September to 30 December 2026, 429 people checked a CV here. Counting only the first check each time someone opened the page (701 checks), this is how they scored:",
    },
    {
      table: {
        head: ["Score", "Share of first checks"],
        rows: [
          ["Under 50%", "38%"],
          ["50% to 74%", "30%"],
          ["75% or more", "32%"],
        ],
      },
    },
    {
      p: "The median was 59%. The checker reads up to 24 terms each posting leans on most, and the median CV was missing 10 of them. In the 174 visits with more than one check, the median went from 56% on the first check to 67.5% on the last. Some of that is edits and some is people trying a different posting. We only receive the score and the counts, so we cannot tell which.",
    },
    { h2: "What this checker actually measures" },
    {
      p: "Paste a job description and upload your CV. You get up to three readings and a short list of fixes:",
    },
    {
      ul: [
        "**Keyword match.** The terms the posting leans on, single words and two-word phrases weighted by how often and how prominently they appear, and how much of that weight your CV covers. This is your main score.",
        "**Named skills.** The tools and skills the posting names, and which of them your CV leaves out. It only shows when the posting names any.",
        "**Experience match.** The years or seniority the posting asks for, set against what your CV states. It only shows when the posting gives a number or a level.",
        "**What to fix first.** Up to four fixes, such as a missing skill, a term you repeat far more often than the posting does, or a gap in years.",
      ],
    },
    {
      p: "It is deliberately narrow. It tells you about **vocabulary overlap**, which is the thing that determines whether a recruiter's keyword search surfaces you. It does not judge your writing, your layout, or your experience.",
    },
    {
      callout: {
        title: "The extraction test comes free",
        body: "When we read your PDF, look at the text that comes out. If sections land out of order or content is missing, that is exactly what an applicant tracking system will extract from your file, and it is a layout problem, not a keyword problem.",
      },
    },
    {
      p: "Applying through a specific system? See how [Workday](/workday-resume-format), [Greenhouse](/greenhouse-ats-resume) and [Lever](/lever-ats-resume) read a CV before anyone searches it.",
    },

    { h2: "What to do with a low score" },
    {
      ol: [
        "**Check the vocabulary first.** If the posting says *stakeholder management* and you wrote *keeping people informed*, you are describing the same work in words nobody searches for.",
        "**Spell out acronyms both ways.** Write \"search engine optimisation (SEO)\" so a literal search for either form finds you.",
        "**Move the relevant evidence up.** A perfect match buried in your third role does less than a partial match in your first two bullets.",
        "**Put keywords inside bullets, not just in a skills list.** A skills list is a claim; a bullet with a number is proof.",
        "**Then re-run the check.** When people checked more than once in a visit, the median score rose from 56% on the first check to 67.5% on the last.",
      ],
    },

    { h2: "No login, nothing stored, unlimited checks" },
    {
      p: "The whole check runs in your browser using JavaScript on the page. There is no account wall, no email gate, and no file sent to a server. Close the tab and the text is gone. That is the difference between this page and checkers that ask you to sign up for two free scans.",
    },

    { h2: "Checker vs Jobscan vs a full rewrite" },
    {
      table: {
        head: ["", "This checker", "Jobscan", "Tailoring from a job link"],
        rows: [
          ["Needs an account", "No", "Yes", "Yes"],
          ["Sends your file to a server", "No", "Yes", "Yes, to your account"],
          ["Job-description matching", "Yes", "Yes", "Yes"],
          ["Rewrites the CV", "No", "No", "Yes"],
          ["Free limit", "Unlimited", "A few scans / month", "Review a draft free; PDF download is paid"],
        ],
      },
    },
    {
      p: "Jobscan is the benchmark match rate. This page is the no-login diagnostic. If you want the rewrite as well, use the [AI resume tailor](/tailor-cv-from-job-link) or the [AI resume optimizer](/resume-optimizer). A longer comparison of free checkers is in [best free ATS resume checkers 2026](/blog/best-free-ats-resume-checkers-2026).",
    },

    { h2: "Checker, or tailoring?" },
    {
      p: "This page diagnoses. It does not rewrite. That distinction matters, because the rewrite is the part that takes twenty to forty minutes per role, which is why most people stop tailoring after a dozen applications.",
    },
    {
      table: {
        head: ["", "This checker", "Tailoring from a job link"],
        rows: [
          ["Tells you what is missing", "Yes", "Yes"],
          ["Rewrites your summary and bullets", "No", "Yes"],
          ["Writes a matching cover letter", "No", "Yes"],
          ["Reads a job URL directly", "No", "Yes"],
          ["Needs an account", "No", "Yes"],
          ["Exports a formatted PDF", "No", "Yes"],
        ],
      },
    },
    {
      p: "If you would rather skip the manual rewrite, [tailor your CV from the job link](/tailor-cv-from-job-link) instead. It reads the posting for you and produces the rewritten CV and cover letter directly. The [step-by-step tailoring guide](/blog/how-to-tailor-cv-to-job-description) covers the manual method in full if you prefer to do it yourself.",
    },
  ],
  related: [
    {
      label: "Resume job match checker",
      href: "/resume-job-match-checker",
      body: "A fit readout: skills, keywords, experience, and the first five things to fix.",
    },
    {
      label: "AI resume tailor",
      href: "/tailor-cv-from-job-link",
      body: "Paste the posting URL and get a rewritten CV and cover letter in under a minute.",
    },
    {
      label: "The complete ATS resume guide",
      href: "/blog/ats-resume-guide",
      body: "Formatting, keywords, file types, and the mistakes that get CVs filtered out.",
    },
  ],
};

export const freeAtsKeywordChecker = {
  slug: "free-ats-keyword-checker",
  seoTitle: "Free ATS Keyword Checker for Job Postings",
  description:
    "Paste a job description and get the ranked list of keywords an applicant tracking system will index it by. Free, no sign-up, runs entirely in your browser.",
  keywords: [
    "ats keyword checker",
    "free ats keyword checker",
    "job description keyword extractor",
    "resume keyword finder",
    "ats keywords",
    "keyword scanner for resume",
  ],
  eyebrow: "Free tool",
  breadcrumbName: "ATS keyword checker",
  h1: "Free ATS keyword checker",
  lede:
    "Paste any job description and get the ranked list of terms it actually leans on: the vocabulary a recruiter will search with and an ATS will index. No account, no email, no limit.",
  ctas: [
    { label: "Score my CV too", href: "/ats-resume-checker" },
    { label: "Tailor from a job link", href: "/tailor-cv-from-job-link", variant: "secondary" },
  ],
  tool: "keywords",
  faqs: [
    {
      q: "How do I find the keywords in a job description?",
      a: "Paste the full posting into the box above. The tool ranks single words and two-word phrases by how much weight the posting gives them, so the terms at the top are the ones repeated across the summary, the responsibilities, and the requirements.",
    },
    {
      q: "Which keywords matter most on a CV?",
      a: "The exact job title, named tools and technologies, certifications, and any phrase that appears in more than one section of the posting. Those are what recruiters type into a search box, and they are matched as literal strings rather than by meaning.",
    },
    {
      q: "How many keywords should I include?",
      a: "Cover the terms you can honestly evidence and stop there. Density targets are a myth. Repeating a term ten times does not outrank mentioning it once inside a bullet with a result attached, and it reads badly to the human at the end.",
    },
    {
      q: "Do I need to give my email to see the results?",
      a: "No. The full ranked list appears immediately and the extraction runs in your browser, so nothing is uploaded and there is nothing to gate.",
    },
    {
      q: "What is the difference between this and the ATS resume checker?",
      a: "This page only needs the job description and shows you what the posting is asking for. The ATS resume checker also takes your CV and scores how much of that vocabulary you already cover, plus what is missing.",
    },
  ],
  blocks: [
    { h2: "Why keyword extraction is the first step" },
    {
      p: "Before you rewrite a single bullet you need to know what the employer is actually asking for, not what the role is called, but which specific terms carry the weight. Postings bury this: a requirement mentioned once in a bullet list matters far less than a phrase repeated in the summary, the responsibilities, and the requirements.",
    },
    {
      p: "Ranking the terms makes that visible in a few seconds instead of two careful readings.",
    },

    { h2: "How to use the list" },
    {
      steps: [
        {
          title: "Sort into can, partly, and cannot",
          body: "Split the ranked terms into what you can strongly evidence, what you can weakly evidence, and what you cannot claim. The first group drives your rewrite; the third tells you whether the role is a genuine fit.",
        },
        {
          title: "Put the top terms in your summary",
          body: "Anything in the top five belongs in your professional summary, with evidence attached, not buried in your third bullet under your second job.",
        },
        {
          title: "Prove each term in a bullet",
          body: "A skills list is a claim. A bullet that names the tool, the action, and the number is proof. Aim for every important term to appear at least once as proof.",
        },
        {
          title: "Score the result",
          body: "Once you have rewritten, run the CV and the posting through the [ATS resume checker](/ats-resume-checker) to confirm the gap actually closed.",
        },
      ],
    },

    { h2: "A note on what this cannot do" },
    {
      p: "This is a frequency-and-phrase heuristic, not a language model. It is very good at showing you what a posting emphasises and completely unable to tell you whether *managed a P&L* and *owned the budget* mean the same thing in your industry. Use your judgement on synonyms, and read the [ATS resume guide](/blog/ats-resume-guide) for how keyword matching actually behaves inside a real system.",
    },
  ],
  related: [
    {
      label: "ATS resume checker",
      href: "/ats-resume-checker",
      body: "Add your CV and get a match score plus the terms you are missing.",
    },
    {
      label: "How to tailor your CV",
      href: "/blog/how-to-tailor-cv-to-job-description",
      body: "The step-by-step method, with a full before-and-after example.",
    },
    {
      label: "CV action verbs by industry",
      href: "/blog/cv-action-verbs-tech",
      body: "Verb lists for tech, marketing, finance, healthcare, and sales.",
    },
  ],
};

export const resumeOptimizer = {
  slug: "resume-optimizer",
  seoTitle: "Resume Optimizer: Free ATS Score, Then an AI Rewrite",
  description:
    "Free resume optimizer. Paste a job posting and upload your resume to see your match score and missing keywords, no login. Then have AI rewrite it for that job.",
  keywords: [
    "resume optimizer",
    "free resume optimizer",
    "resume optimizer free",
    "cv optimizer",
    "ai cv optimizer",
    "cv optimiser",
    "resume optimizer tool",
    "ai resume writer",
    "optimize resume for ats",
    "ai resume optimizer",
    "improve my resume with ai",
  ],
  eyebrow: "CV optimizer",
  breadcrumbName: "CV and resume optimizer",
  h1: "Resume optimizer",
  lede:
    "Paste a job posting and upload your resume. You get a free match score and the keywords you are missing, with no login. When you want the fixes done for you, FitMyCV rewrites your resume for that job from the job link.",
  ctas: [
    { label: "Optimize my CV", href: "/tailor-cv-from-job-link" },
    { label: "Check my score first", href: "#tool", variant: "secondary" },
  ],
  tool: "match",
  faqs: [
    {
      q: "Is this resume optimizer free?",
      a: `The score is free: your match against the posting and the keywords you are missing, with no login and no limit. It runs in your browser. The AI rewrite, the cover letter and the PDF export are paid: $${PRICING.month.price} a month or $${PRICING.lifetime.price} once.`,
    },
    {
      q: "Are resume optimizers worth it?",
      a: "A score on its own tells you what is wrong but leaves the editing to you. That is useful if you have the time. An optimizer earns its price when it does the rewrite for each job and keeps your real experience. If a tool invents skills or numbers, it is not worth using at any price.",
    },
    {
      q: "What does a resume optimizer actually do?",
      a: "It takes a CV you already have and improves it against a target: stronger verbs, quantified bullets, sections ordered by relevance, and the vocabulary the posting uses. It does not invent experience. It changes which of your real experience leads and how it is described.",
    },
    {
      q: "Is a CV optimizer the same as a resume optimizer?",
      a: "Yes. CV is the usual word in the UK, Europe, Africa and much of Asia, and resume is the usual word in the US and Canada. Both mean the document you send with a job application, and this tool works on either. Use whichever word the employer uses in the posting.",
    },
    {
      q: "Will an AI-optimized resume still sound like me?",
      a: "It should, and that is the test to apply. Good optimisation keeps your achievements, your numbers, and your register, and changes emphasis and phrasing. If the output reads like a press release full of superlatives with no specifics, edit it back.",
    },
    {
      q: "Can a resume optimizer fix a CV that keeps getting rejected?",
      a: "It fixes two of the three common causes: weak keyword coverage and buried relevance. It cannot fix a layout that scrambles when parsed, so if your CV is a two-column template with a sidebar, change that first. The third cause, a genuine experience gap, no tool can fix.",
    },
    {
      q: "Is it safe to run my CV through an AI tool?",
      a: "Check what each tool does with your data before uploading. FitMyCV stores your reference CV so you only upload it once, and you can delete it and your account at any time. Our free browser-based checkers never transmit anything at all.",
    },
    {
      q: "How is this different from a resume builder?",
      a: "A builder creates a document from scratch, usually starting from a template and a job title. An optimizer starts from the CV you already have and improves it against a specific posting. If you have no CV yet, start with a builder; if you have one that is not getting responses, optimise.",
    },
    {
      q: "How long does optimising a resume take?",
      a: "By hand, twenty to forty minutes per role: rereading the posting, remapping bullets, rewriting the summary. From a job link it is under a minute to a first draft, and then however long you want to spend reviewing and adjusting it.",
    },
  ],
  blocks: [
    { h2: "What you get free, and what is paid" },
    {
      table: {
        head: ["", "Free, no login", "Paid"],
        rows: [
          ["Match score against the posting", "Yes", "Yes"],
          ["Keywords the posting expects that your resume is missing", "Yes", "Yes"],
          ["Number of checks", "No limit", "No limit"],
          ["Resume rewritten for the job", "No", "Yes, from the job link"],
          ["Matching cover letter", "No", "Yes"],
          ["ATS-safe PDF download", "No", "Yes"],
        ],
      },
    },
    {
      p: `Paid is $${PRICING.month.price} a month or $${PRICING.lifetime.price} once. Start with the free score above. If the gap is small, fix it by hand. If it is large, or you are applying to many jobs, [let FitMyCV rewrite it from the job link](/tailor-cv-from-job-link).`,
    },

    { h2: "How to optimize your resume for a job" },
    {
      ol: [
        "**Read the posting for what it repeats.** The skills, tools and duties it names more than once are the ones the employer cares about most.",
        "**Run the free score.** See which of those terms your resume never mentions.",
        "**Add only what you can back up.** Put each missing term into a real bullet with a result. Skip anything you have not done.",
        "**Move the best evidence up.** In each role, the bullets that answer the posting go first.",
        "**Rewrite the summary for this job.** Name the job title and the two or three things the posting leans on hardest.",
        "**Check again, then export a single-column PDF.** Plain layouts read cleanly in applicant tracking systems.",
      ],
    },

    { h2: "The three reasons a CV gets ignored" },
    {
      p: "Before optimising anything, it is worth knowing which problem you actually have. They need different fixes.",
    },
    {
      table: {
        head: ["Symptom", "Cause", "Fix"],
        rows: [
          [
            "No responses at all, across role types",
            "Layout scrambles on parse, or contact details are in the header",
            "Rebuild as single-column with details in the body",
          ],
          [
            "Responses for some roles, silence for others",
            "Generic CV that matches some postings by luck",
            "Tailor per posting, which is what an optimizer is for",
          ],
          [
            "Recruiter calls that go nowhere",
            "Bullets describe duties, not outcomes",
            "Rewrite bullets as verb, action, number",
          ],
        ],
      },
    },
    {
      p: "The [free ATS resume checker](/ats-resume-checker) tells you quickly which of these you are dealing with: upload your CV and see whether the text arrives intact and whether the vocabulary matches.",
    },

    { h2: "What the optimizer changes" },
    {
      ul: [
        "**The professional summary:** rewritten to name the target title and the two or three requirements the posting leans on hardest, with evidence attached.",
        "**Bullet order:** the bullets that answer the posting move to the top of each role, where they are actually read.",
        "**Bullet wording:** weak verbs replaced, duties converted into outcomes, and your numbers kept in place.",
        "**Vocabulary:** the posting's exact terms and acronyms used where they honestly apply, so recruiter searches surface you.",
        "**The skills section:** reordered around the must-haves and trimmed of anything irrelevant to this role.",
        "**Layout:** exported as a single-column, text-based PDF that survives extraction.",
      ],
    },
    {
      callout: {
        title: "What it never changes",
        body: "Your employers, your dates, your job titles, and your achievements. An optimizer that invents any of those is not optimising, and the interview will find it.",
      },
    },

    { h2: "How it works" },
    {
      steps: [
        {
          title: "Upload your CV once",
          body: "It becomes your reference CV, parsed into structured sections. You never upload it again.",
        },
        {
          title: "Paste the job link",
          body: "LinkedIn, Indeed, Glassdoor, or a company careers page. The posting is read and its requirements and vocabulary extracted.",
        },
        {
          title: "Review the rewrite",
          body: "Summary, bullets, and skills come back rewritten against that posting. Edit anything inline. It is your CV and your judgement about your own work is better than any model's.",
        },
        {
          title: "Export and apply",
          body: "Download an ATS-safe PDF of the CV and the matching cover letter, generated from the same posting so the two documents agree.",
        },
      ],
    },

    { h2: "Optimise for the posting, not for a score" },
    {
      p: "It is tempting to treat a match percentage as the goal. It is not. It is a proxy. A CV stuffed with terms you cannot defend scores well and interviews badly. The honest version of optimisation is: cover everything you can genuinely evidence, describe it in the words the employer uses, and put the strongest evidence where it gets read.",
    },
    {
      p: "If you would rather do all of that by hand, the [step-by-step tailoring guide](/blog/how-to-tailor-cv-to-job-description) is the same method written out, and the [ATS resume guide](/blog/ats-resume-guide) covers the formatting rules underneath it.",
    },
    {
      cta: {
        title: "Optimise your CV for the next role",
        body: "Paste the job link and see your CV rewritten against that specific posting.",
        href: "/tailor-cv-from-job-link",
        label: "Optimize my CV",
      },
    },
  ],
  related: [
    {
      label: "Tailor from a job link",
      href: "/tailor-cv-from-job-link",
      body: "The full flow: paste a posting URL, get a tailored CV and cover letter.",
    },
    {
      label: "ATS resume checker",
      href: "/ats-resume-checker",
      body: "Find out which of the three problems your CV actually has.",
    },
    {
      label: "Cover letter builder",
      href: "/cover-letter-builder",
      body: "A matching cover letter written from the same job posting.",
    },
  ],
};

export const resumeJobMatchChecker = {
  slug: "resume-job-match-checker",
  seoTitle: "Free Resume Job Match Checker: No Sign-Up",
  description:
    "Upload your resume and paste a job description. See your match score, missing keywords, and the top five fixes. Free, no login, read in your browser.",
  keywords: [
    "resume job match checker",
    "resume match checker",
    "match resume to job description",
    "compare resume to job description",
    "resume vs job description",
    "resume keyword match",
    "resume skills gap checker",
    "job description resume matcher",
    "resume compatibility checker",
    "resume relevance checker",
    "resume keyword gap checker",
  ],
  eyebrow: "Free tool",
  breadcrumbName: "Resume job match checker",
  h1: "Resume job match checker",
  lede:
    "Upload your resume and paste the job description. See your match score, the skills you already cover, what is missing, and the first five things to fix before you apply.",
  ctas: [
    { label: "Check my match", href: "#tool" },
    { label: "Tailor my CV instead", href: "/tailor-cv-from-job-link", variant: "secondary" },
  ],
  tool: "job-match",
  howTo: {
    name: "How to check your resume against a job description",
    description:
      "Compare your resume to a specific job posting and see the skills, keywords, and experience gaps.",
    steps: [
      {
        name: "Upload your resume",
        text: "Drop the PDF. We pull the text out so you do not have to copy it.",
      },
      {
        name: "Paste the job description",
        text: "Copy the full posting you are applying to and paste it into the job description box.",
      },
      {
        name: "Read the match and the gaps",
        text: "You get an overall match score, strong and missing skills, experience, skills, and keyword scores, plus five concrete fixes.",
      },
    ],
  },
  faqs: [
    {
      q: "What does the match score mean?",
      a: "It is a coverage score from your CV and the posting: named skills, posting keywords, and a light experience signal from years and seniority. Treat 75% and above as strong coverage, 50 to 75% as worth a tailoring pass, and below 50% as either a generic resume or a genuine stretch. It is not a prediction that you will get an interview.",
    },
    {
      q: "Is this resume job match checker free?",
      a: "Yes. There is no sign-up and no usage limit. The whole check runs in your browser, and nothing is stored.",
    },
    {
      q: "Does my resume get uploaded or stored?",
      a: "The PDF is read in this tab. The file is never sent to a server. Close the tab and it is gone.",
    },
    {
      q: "How is this different from the ATS resume checker?",
      a: "The ATS resume checker is a single keyword-overlap score. This page splits the result into experience, skills, and keywords, lists strong versus missing skills, and gives you five things to improve. Use this when you want a fit readout. Use the ATS checker when you only need missing terms.",
    },
    {
      q: "Should I add every missing skill to my resume?",
      a: "Only the ones you can honestly evidence. Put each one inside a bullet that shows you used it and what happened. Claiming tools you have never used just moves the rejection to the interview.",
    },
    {
      q: "What do experience, skills, and keyword scores measure?",
      a: "Skills are named tools and methods we can read in both texts, such as React or project management. Keywords are the other terms the posting leans on. Experience looks for years, seniority words, and role phrases. If the posting never mentions years, that part does not drag the score down.",
    },
    {
      q: "Does a high match guarantee an interview?",
      a: "No. Coverage helps a recruiter find you. The bullets are what earn the call. Once the score looks healthy, spend the rest of your time putting a number on each claim.",
    },
  ],
  blocks: [
    { h2: "What this checker measures" },
    {
      p: "It compares the resume you upload with the job description you paste. You get one overall match, then three parts: skills you share, keywords the posting leans on, and a light experience signal from years and seniority.",
    },
    {
      p: "That is deliberately narrow. It tells you about overlap between two documents. It does not rank you inside Workday, Greenhouse, or Lever, and it does not judge your writing.",
    },
    {
      callout: {
        title: "This is not another ATS checker",
        body: "The [ATS resume checker](/ats-resume-checker) stays the keyword diagnostic. This page answers a different question: how well does this resume fit this job, and what should I fix first?",
      },
    },

    { h2: "How to read the result" },
    {
      ol: [
        "**Strong matches** are named skills that appear in both texts. Keep those in bullets with a result attached.",
        "**Missing or weak matches** are skills the posting names that your resume never mentions. Add only the ones you can evidence.",
        "**Experience, skills, and keyword scores** show which part of the gap is vocabulary and which part is scope.",
        "**Top 5 things to improve** is the order to work in. Fix those five, then run the check again.",
      ],
    },

    { h2: "What to do after a low match" },
    {
      ol: [
        "**Start with skills you already have under different words.** If the posting says GraphQL and you wrote API queries, use their term in a real bullet.",
        "**Move the matching roles up.** A five-year overlap buried in role three does less than a shorter overlap in the first two bullets.",
        "**Leave out skills you cannot defend.** A higher score that you cannot talk through is a wasted interview.",
        "**Then rewrite, or let FitMyCV do it.** The [AI resume tailor](/tailor-cv-from-job-link) uses the same posting and your real experience.",
      ],
    },

    { h2: "No login, nothing stored, unlimited checks" },
    {
      p: "The check runs in your browser. There is no account wall, no email gate, and no file sent to a server. Close the tab and the text is gone.",
    },

    { h2: "Match checker, or a full rewrite?" },
    {
      table: {
        head: ["", "This checker", "ATS resume checker", "Tailoring from a job link"],
        rows: [
          ["Needs an account", "No", "No", "Yes"],
          ["Sends your file to a server", "No", "No", "Yes, to your account"],
          ["Overall match score", "Yes", "Keyword score only", "Yes"],
          ["Skills versus keywords", "Yes", "No", "Yes"],
          ["Top fixes", "Yes", "Missing terms", "Rewritten CV"],
          ["Rewrites the CV", "No", "No", "Yes"],
        ],
      },
    },
    {
      p: "If you want the rewrite next, use the [AI resume tailor](/tailor-cv-from-job-link) or the [AI resume optimizer](/resume-optimizer). If you only want missing keywords, use the [ATS resume checker](/ats-resume-checker).",
    },
  ],
  related: [
    {
      label: "Tailor my CV to this job",
      href: "/tailor-cv-from-job-link",
      body: "Paste the posting URL and get a rewritten CV and cover letter.",
    },
    {
      label: "ATS resume checker",
      href: "/ats-resume-checker",
      body: "A keyword-only score plus the terms your CV never mentions.",
    },
    {
      label: "How to tailor a CV to a job description",
      href: "/blog/how-to-tailor-cv-to-job-description",
      body: "The manual method if you would rather rewrite the bullets yourself.",
    },
  ],
};
