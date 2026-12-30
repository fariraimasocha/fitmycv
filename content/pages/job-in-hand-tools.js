// Free tools for someone holding one job posting. PostHog showed that pages
// where the visitor brings a posting convert to sign ups (the job match
// checker, the ATS checker); pages without one do not. So each of these takes
// the posting, and its closing card hands that posting to the tailor.

export const jobRequirementsChecker = {
  slug: "job-requirements-checker",
  seoTitle: "Job Requirements Checker: Am I Qualified? Free",
  description:
    "Paste the job requirements and upload your CV. See which requirements your CV shows, which it misses, and what to fix before you apply. Free, no login.",
  keywords: [
    "job requirements checker",
    "am i qualified for this job",
    "skills gap analysis",
    "job requirements",
    "check job requirements against resume",
    "do i meet the job requirements",
  ],
  eyebrow: "Free tool",
  breadcrumbName: "Job requirements checker",
  h1: "Job requirements checker",
  lede:
    "Not sure you are qualified? Upload your CV and paste the job requirements. See the requirements your CV already shows, the ones it never mentions, and the first things to fix. No login, read in your browser.",
  ctas: [
    { label: "Check the requirements", href: "#tool" },
    { label: "Tailor my CV instead", href: "/tailor-cv-from-job-link", variant: "secondary" },
  ],
  tool: "job-match",
  howTo: {
    name: "How to check if you meet the job requirements",
    description: "Compare your CV with the requirements in one job posting.",
    steps: [
      { name: "Upload your CV", text: "Drop the PDF. The text is read in your browser." },
      { name: "Paste the job posting", text: "Paste the whole advert, requirements included. The terms it repeats count most." },
      { name: "Read the gaps", text: "Each requirement your CV does not show is listed. Add the ones you have done. Prepare an honest answer for the rest." },
    ],
  },
  faqs: [
    {
      q: "Should I apply if I do not meet every requirement?",
      a: "Often, yes. Postings mix must haves with nice to haves, and the people who wrote them know few candidates tick every box. Apply when you meet the core of the role and can explain the rest. This tool shows you which part is which for your CV.",
    },
    {
      q: "How do I tell a must have from a nice to have?",
      a: "Look at the words around it. Required, must, and essential mark the must haves. Preferred, bonus, and nice to have mark the rest. A skill the posting names several times is almost always a must have.",
    },
    {
      q: "What counts as meeting a requirement?",
      a: "This tool checks whether your CV uses the same skill or term as the posting. If you have the skill but your CV says it in other words, it shows as missing, because a recruiter skimming the page or an ATS search may miss it too.",
    },
    {
      q: "What is a skills gap analysis?",
      a: "It is a list of the skills a job needs set against the skills you can show. For one application, that means the posting against your CV, which is what this tool does.",
    },
    {
      q: "Is my CV stored?",
      a: "No. The PDF is read inside your browser tab and nothing is uploaded or saved.",
    },
  ],
  blocks: [
    { h2: "Requirements come in three kinds" },
    {
      ol: [
        "**Hard skills.** Tools, methods, certificates. Easy to check and easy to add to a CV if you have them.",
        "**Experience.** Years in a role, an industry, or a level of seniority. Show it with dates and titles.",
        "**Soft skills.** Communication, ownership, working with stakeholders. Prove them with a line that shows the result, not with the word itself.",
      ],
    },
    { h2: "Missing a requirement is not the end" },
    {
      p: "If you have done the work and your CV does not say so, fix the CV. That is the most common gap and the quickest to close. If you have not done it, look for the nearest thing you have done and say how you would learn the rest. Never add a skill you could not talk about for two minutes in an interview.",
    },
    {
      cta: {
        title: "Close the gaps for this job",
        body: "Paste the job link and FitMyCV tailors your CV to the posting, using only your real experience.",
        href: "/tailor-cv-from-job-link",
        label: "Tailor my CV",
      },
    },
  ],
  related: [
    { label: "Resume job match checker", href: "/resume-job-match-checker", body: "A match score for your CV against one posting." },
    { label: "Missing resume keywords", href: "/missing-resume-keywords", body: "Every term the posting uses that your CV does not." },
    { label: "Ghost job checker", href: "/ghost-job-checker", body: "Check the posting is still live before you apply." },
  ],
};

export const tellMeAboutYourselfAnswer = {
  slug: "tell-me-about-yourself-answer",
  seoTitle: "Tell Me About Yourself: Answer From Your CV, Free",
  description:
    "Upload your CV and paste the job posting. Get a tell me about yourself answer and a why do you want this job answer, built from your own CV. Free, no login.",
  keywords: [
    "tell me about yourself",
    "tell me about yourself answer",
    "tell me about yourself generator",
    "why do you want this job",
    "why do you want this job answer",
    "tell me about yourself interview answer",
  ],
  eyebrow: "Free tool",
  breadcrumbName: "Tell me about yourself answer",
  h1: "Tell me about yourself: an answer built from your CV",
  lede:
    "Upload your CV and paste the job you are interviewing for. Get a present, past, future answer to tell me about yourself, plus a start on why do you want this job. Every fact comes from your own CV. No login.",
  ctas: [
    { label: "Write my answer", href: "#tool" },
    { label: "Interview questions for this job", href: "/interview-questions-from-job-description", variant: "secondary" },
  ],
  tool: "intro-answer",
  howTo: {
    name: "How to answer tell me about yourself",
    description: "Build a short answer in three parts from your CV and the job posting.",
    steps: [
      { name: "Upload your CV", text: "Drop the PDF. The text is read in your browser and nothing is stored." },
      { name: "Paste the job posting", text: "The tool reads the role title and the skills the posting repeats." },
      { name: "Say it in your own words", text: "Use the draft as notes, not a script. Fill any grey box with your own detail and practise it out loud." },
    ],
  },
  faqs: [
    {
      q: "What is the best way to answer tell me about yourself?",
      a: "Use three parts. Present: what you do now. Past: one result that shows you can do this job. Future: why this role is your next step. Keep it short and finish on the job they are hiring for.",
    },
    {
      q: "How long should the answer be?",
      a: "Short enough that the interviewer is still listening at the end. Three or four sentences is plenty. They will ask follow up questions about anything that interests them.",
    },
    {
      q: "Should I start with my childhood or my whole history?",
      a: "No. Start with what you do now. The interviewer has your CV, and they want to hear why it adds up to this job.",
    },
    {
      q: "Does this tool make things up?",
      a: "No. Your title, years and result line come from your CV. Anything your CV cannot back up shows as a grey box for you to fill in yourself.",
    },
    {
      q: "How is why do you want this job different?",
      a: "Tell me about yourself is about you. Why do you want this job is about them. Name something in the posting that matches your work, back it with a result, and add one thing about the company you checked yourself.",
    },
  ],
  blocks: [
    { h2: "Present, past, future" },
    {
      table: {
        head: ["Part", "What to say", "Where it comes from"],
        rows: [
          ["Present", "Your current role and what your work covers", "Your CV's title, dates and skills"],
          ["Past", "One result, with a number if you have one", "A line from your CV"],
          ["Future", "Why this job is the next step", "The skills the posting asks for that you have"],
        ],
      },
    },
    { h2: "Mistakes that cost the first minute" },
    {
      ul: [
        "Reading your CV out line by line. They have it in front of them.",
        "Talking about what you want from the company before what you bring.",
        "Ending on the past. Finish on this job, so the next question is about it.",
      ],
    },
    {
      cta: {
        title: "Make your CV tell the same story",
        body: "Paste the job link and FitMyCV tailors your CV to that posting, using only your real experience.",
        href: "/tailor-cv-from-job-link",
        label: "Tailor my CV",
      },
    },
  ],
  related: [
    { label: "Interview questions from a job description", href: "/interview-questions-from-job-description", body: "The questions this job will ask, with proof from your CV." },
    { label: "Questions to ask the interviewer", href: "/questions-to-ask-interviewer", body: "Questions picked from the posting for the end of the interview." },
    { label: "Professional summary generator", href: "/professional-summary-generator", body: "Three CV summaries built from the posting and your CV." },
  ],
};

export const questionsToAskInterviewer = {
  slug: "questions-to-ask-interviewer",
  seoTitle: "Questions to Ask the Interviewer, From the Job Posting",
  description:
    "Paste the job posting and get questions to ask at the end of the interview, picked from what the posting says. Free, no login.",
  keywords: [
    "questions to ask interviewer",
    "questions to ask the interviewer",
    "questions to ask at the end of an interview",
    "good questions to ask in an interview",
    "questions to ask hiring manager",
  ],
  eyebrow: "Free tool",
  breadcrumbName: "Questions to ask the interviewer",
  h1: "Questions to ask the interviewer",
  lede:
    "Paste the job posting. Get questions for the end of the interview, picked from what this posting says about the role, the team and the way they work. Each one shows the line that raised it. No login.",
  ctas: [{ label: "Get my questions", href: "#tool" }],
  tool: "interviewer-questions",
  howTo: {
    name: "How to pick questions to ask the interviewer",
    description: "Turn the job posting into questions for the end of the interview.",
    steps: [
      { name: "Paste the job posting", text: "Paste the full advert. The tool reads the role title, the skills and how the team works." },
      { name: "Pick two or three", text: "Choose the questions whose answers would change whether you take the job." },
      { name: "Listen and follow up", text: "A good follow up on their answer counts for more than a long list of questions." },
    ],
  },
  faqs: [
    {
      q: "How many questions should I ask the interviewer?",
      a: "Two or three. Prepare five in case some get answered during the interview.",
    },
    {
      q: "What questions should I not ask?",
      a: "Anything the posting or the company website already answers. It shows you did not read them. Leave holiday and perks to the offer stage, unless they bring them up.",
    },
    {
      q: "Can I ask about pay in the interview?",
      a: "Yes, if the posting does not give a range. Ask what the range is for the role, plainly. This tool adds that question when the posting has no pay figure.",
    },
    {
      q: "Why does each question show a line from the posting?",
      a: "So you can see why it is there. A question tied to something they wrote shows you read the posting closely.",
    },
  ],
  blocks: [
    { h2: "Questions that tell you something" },
    {
      ol: [
        "**About success.** What would you want done in the first 90 days? The answer tells you what the job really is.",
        "**About the team.** How does the team work, and who would I work with most? The answer tells you the day to day.",
        "**About the process.** What are the next steps? The answer tells you when to follow up.",
      ],
    },
    {
      callout: {
        title: "Ask about what they wrote",
        body: "If the posting says fast paced, ask what a busy week looks like. If it says the role reports to the head of a team, ask how often you would meet. Their words give you the best questions.",
      },
    },
  ],
  related: [
    { label: "Interview questions from a job description", href: "/interview-questions-from-job-description", body: "The questions they are likely to ask you." },
    { label: "Tell me about yourself answer", href: "/tell-me-about-yourself-answer", body: "An answer for the first question, built from your CV." },
    { label: "Job requirements checker", href: "/job-requirements-checker", body: "See which requirements your CV shows." },
  ],
};

export const ghostJobChecker = {
  slug: "ghost-job-checker",
  seoTitle: "Ghost Job Checker: Is This Job Posting Still Open? Free",
  description:
    "Paste a job link or posting. See the signs that it is old, closed or a talent pool ad: posting age, reposts, closing dates and missing pay. Free, no login.",
  keywords: [
    "ghost job checker",
    "ghost jobs",
    "is this job posting real",
    "is this job still open",
    "fake job posting checker",
    "how to spot a ghost job",
  ],
  eyebrow: "Free tool",
  breadcrumbName: "Ghost job checker",
  h1: "Ghost job checker",
  lede:
    "Before you spend an hour on an application, check the posting. Paste the job link or the text and see what it shows: how old it is, whether it was reposted, if the closing date has passed, and whether it reads like a talent pool ad. No login.",
  ctas: [{ label: "Check a job", href: "#tool" }],
  tool: "ghost-job",
  howTo: {
    name: "How to check if a job posting is a ghost job",
    description: "Read a job posting for signs it is closed, old or not tied to an open seat.",
    steps: [
      { name: "Paste the link or the posting", text: "A link is opened once to read the page. For links on Greenhouse, Lever and Ashby, the employer's own job board is asked if the job is still listed. Pasted text is read in your browser." },
      { name: "Read the signals", text: "A sign from the posting shows the line that raised it. One weak sign alone is not a red warning. It takes two." },
      { name: "Check the source", text: "If anything looks off, find the same job on the company's own careers page before you apply." },
    ],
  },
  faqs: [
    {
      q: "What is a ghost job?",
      a: "A job ad with no open seat behind it. It may be an old posting nobody took down, a standing ad to collect CVs, or a role on hold.",
    },
    {
      q: "Can this tool prove a job is fake?",
      a: "No. It reads what the posting shows: dates, repost notes, closing dates, talent pool wording, pay and length. For links on Greenhouse, Lever and Ashby it also asks the employer's own job board if the job is still listed. A posting can pass every check and still be on hold, or fail one and be real. Use it to decide where to look closer.",
    },
    {
      q: "Why does a missing pay range count?",
      a: "Several US states and some other countries require a pay range in job ads. A missing range is not proof of anything, but it is worth asking about.",
    },
    {
      q: "Some job sites do not show the posting date. What then?",
      a: "The tool can only read what the page shows. If there is no date, check the company's own careers page, or ask the recruiter if the role is still open.",
    },
    {
      q: "What do I do if the posting looks closed?",
      a: "Look for the same role on the company's careers page. If it is not there, move on. If it is, apply there instead of through the old listing.",
    },
  ],
  blocks: [
    { h2: "What the checker looks for" },
    {
      table: {
        head: ["Signal", "Why it matters"],
        rows: [
          ["Closed notice", "The page says it no longer accepts applications"],
          ["Employer's job board", "For Greenhouse, Lever and Ashby links: whether the employer still lists the job"],
          ["Posting age", "A posting from weeks ago may already be filled or paused"],
          ["Reposted", "The ad may run all the time, or the first round found no one"],
          ["Closing date", "If it has passed, the application will most likely go nowhere"],
          ["Talent pool wording", "Future opportunities can mean there is no open seat today"],
          ["No pay range", "Worth asking about, and required in some places"],
          ["Very short posting", "Little detail about the duties"],
        ],
      },
    },
    {
      p: "None of these is proof on its own. Two or three together are a good reason to check the company's careers page, or message the recruiter, before you spend time on the application.",
    },
  ],
  related: [
    { label: "Save a job posting as PDF", href: "/save-job-posting-as-pdf", body: "Keep the posting before it comes down." },
    { label: "Job requirements checker", href: "/job-requirements-checker", body: "See which requirements your CV shows." },
    { label: "Which ATS does a company use?", href: "/ats", body: "Paste a job link and see the hiring system behind it." },
  ],
};
