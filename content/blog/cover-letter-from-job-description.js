export const meta = {
  slug: "cover-letter-from-job-description",
  // Out of Google, Nov 26 2026 triage: 0 clicks in 90 days (58 impressions, avg position 6.0).
  noindex: true,
  title: "How to Write a Cover Letter From a Job Description",
  seoTitle: "Cover Letter From a Resume and Job Description",
  description:
    "How to write a cover letter from your resume and a job description: map each paragraph to a line in the posting. A worked example, then the AI path.",
  excerpt:
    "A cover letter is not a summary of your CV. It is three paragraphs that answer three lines in the posting. Here is a worked letter, then the faster way to draft one.",
  date: "2026-08-28",
  updated: "2026-11-19",
  readingTime: 8,
  category: "Cover Letters",
  series: "cover-letters",
  tags: ["cover letter", "job description", "tailoring", "ai"],
  image: "/blog/cover-letter-from-job-description.jpg",
  imageAlt:
    "Illustration of an AI cover letter generator working from a resume and a job description: three paragraphs, each tied to a line in the job posting",
  keywords: [
    "ai cover letter generator from resume and job description",
    "how to tailor cover letter to job description",
    "cover letter from job description",
    "generate cover letter from resume and job description",
    "tailor cover letter to job posting",
  ],
};

export const faqs = [
  {
    q: "How do I write a cover letter from a job description?",
    a: "Pull three lines from the posting: the title, the heaviest requirement, and the obvious objection or second requirement. Write one paragraph for each. Every sentence should point at a line in the advert and a fact on your resume. If you cannot point at both, cut the sentence.",
  },
  {
    q: "Can an AI cover letter generator use my resume and the job description?",
    a: "Yes, if the tool reads both. A generator that only swaps the company name into a template is not using the job description. FitMyCV reads the posting from a URL, matches it against your uploaded CV, and drafts a letter from that intersection. You still edit before you send.",
  },
  {
    q: "How do I tailor a cover letter to a job description without sounding generic?",
    a: "Quote the posting's vocabulary only where it is true of you, and attach a number. “I am passionate about customer success” is generic. “Your posting leads with reducing churn; I took a 40-account book from 11% to 6%” is tailored.", // copy-ok: quoted as the bad example
  },
  {
    q: "Should the cover letter repeat the resume?",
    a: "No. The letter should go one level deeper on one achievement, or say the thing the CV cannot: why this company, why this pivot, why the gap. If a paragraph could sit on the CV unchanged, it does not belong in the letter.",
  },
  {
    q: "Is an AI-generated cover letter from a job description free?",
    a: "You can generate one on FitMyCV for free and see a preview: the opening paragraph of the letter, next to the tailored CV. One payment unlocks the full letter and PDF downloads. If you only want the method, the worked example below is enough to write one by hand.",
  },
];

export const blocks = [
  {
    p: "To write a cover letter from a job description, **pick three lines from the posting and answer each one with a fact from your CV**. One paragraph per line. Cut every sentence that does not point at both. That is the whole method, and the rest of this post shows it on a real example.",
  },
  {
    figure: {
      src: "/blog/cover-letter-from-job-description-three-lines.jpg",
      alt: "A job posting with three highlighted lines, each linked to one paragraph of a three paragraph cover letter",
      caption: "Three lines from the posting become three paragraphs.",
      width: 1200,
      height: 800,
    },
  },
  {
    p: "Most cover letters fail because they summarise the CV. The recruiter already has the CV. What they do not have is a short argument that this posting and this person belong together. That argument is built from the job description, not from a template.",
  },
  {
    p: "This is how to tailor a cover letter to a job description: pick three lines from the advert, answer each with evidence from your resume, and stop. Then a note on when an AI cover letter generator from resume and job description is faster than doing it by hand. Not sure you need a letter at all? Our guide on [whether you need a cover letter](/blog/do-i-need-a-cover-letter) covers when to send one and when to skip it.",
  },

  { h2: "How to tailor a cover letter to a job description" },
  {
    ol: [
      "**Print or paste the posting** and underline the title, the heaviest requirement, and the line that might count you out (a domain, a tool, a gap).",
      "**Find one resume fact for each underline.** If you cannot find one, that paragraph becomes honesty, not invention.",
      "**Write three short paragraphs** in that order. Opening names the role. Body one answers the heaviest requirement. Body two handles the second requirement or the objection.",
      "**Cut any sentence** that does not point at both the posting and your resume.",
    ],
  },

  { h2: "The posting this letter answers" },
  {
    p: "Role: Customer Success Manager at a B2B SaaS company. The advert leads with reducing logo churn, onboarding enterprise accounts, and “experience in a customer-facing SaaS role”. It mentions Gainsight as a plus, not a must.",
  },
  {
    ul: [
      "**Line 1 (title):** Customer Success Manager, B2B SaaS.",
      "**Line 2 (heaviest):** Reduce churn and onboard enterprise accounts.",
      "**Line 3 (plus):** Gainsight or similar CS platform. Candidate has not used Gainsight; has used a shared health-score sheet.",
    ],
  },

  { h2: "The worked letter, paragraph by paragraph" },
  {
    compare: {
      title: "Opening: answers the title",
      context:
        "Do not write “I am writing to apply”. Name the role and the one reason you fit.",
      before:
        "I am writing to apply for the Customer Success Manager position at your company. I am a passionate professional who thrives in fast-paced environments and would be a great fit for your team.",
      after:
        "I am applying for the Customer Success Manager role because I have spent four years onboarding enterprise accounts and cutting logo churn, most recently taking a 40-account book from 11% annual churn to 6% without adding headcount.",
    },
  },
  {
    p: "That opening uses the posting's words (Customer Success Manager, enterprise accounts, churn) and a resume fact with a number. Nothing else.",
  },
  {
    compare: {
      title: "Body: answers the heaviest requirement",
      context:
        "Go one level deeper than the CV bullet: the constraint, the decision, the result.",
      before:
        "In my current role I am responsible for a portfolio of customers and work closely with cross-functional teams to drive success and ensure a great customer experience.",
      after:
        "The posting weights reducing churn. My last book was 40 mid-market and enterprise logos. I introduced a 30-day onboarding checklist and a monthly health review with CS and sales; logo churn fell from 11% to 6% in four quarters, and expansion in that book covered the lost revenue.",
    },
  },
  {
    compare: {
      title: "Close: the plus, honestly",
      context:
        "The advert mentions Gainsight. The candidate has not used it. Do not claim it.",
      before:
        "I am familiar with industry-leading customer success platforms and am a fast learner, excited to grow with your team.",
      after:
        "I have not used Gainsight. I have run a shared health-score sheet and QBR pack for the same job those tools do. I can learn the product; I already do the motion your posting describes.",
    },
  },
  {
    callout: {
      title: "The rule",
      body: "If a requirement is not on your resume, say so in one line and point at the closest real motion. Inventing Gainsight is how you fail the second interview.",
    },
  },

  { h2: "AI cover letter generator from resume and job description" },
  {
    figure: {
      src: "/blog/cover-letter-from-job-description-overlap.jpg",
      alt: "A CV and a job posting overlapping, with the overlap highlighted and an arrow leading to a letter",
      caption: "A good letter only uses the overlap between your CV and the posting.",
      width: 1200,
      height: 800,
    },
  },
  {
    p: "The method above is forty minutes when you already know the story. It is longer when you are writing ten letters a week. An AI cover letter generator from resume and job description is useful only if it reads both documents. Most “generators” paste your name into a template. That is not tailoring.",
  },
  {
    p: "FitMyCV [reads the job link](/ai-cover-letter-generator), matches the posting against your uploaded CV, and drafts the three paragraphs from that overlap. Same honesty rule as above: it does not add tools or metrics you did not supply. You edit the draft, then export a PDF.",
  },
  {
    p: "Use the generator when volume is the bottleneck. Use the worked letter when you want to control one application by hand.",
  },
  {
    cta: {
      title: "Draft the letter from the posting, not a template",
      body: "Upload your CV once, paste the job URL, and get a cover letter that references the actual role and your actual evidence.",
      href: "/ai-cover-letter-generator",
      label: "Generate a cover letter from a job link",
    },
  },

  { h2: "The checklist" },
  {
    ul: [
      "Three paragraphs. Three lines from the posting. Nothing else.",
      "Every sentence points at the advert and at your resume.",
      "Numbers stay yours. If a metric is missing, you supply it.",
      "Unsupported tools stay off the page, or you name the gap in one honest line.",
      "Edit any generated draft before you send it.",
    ],
  },
];

const post = { meta, faqs, blocks };
export default post;
