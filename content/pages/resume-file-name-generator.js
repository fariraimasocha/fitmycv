// Resume file name generator landing page.
// A tiny utility with a real search intent behind it: "what should I name my
// resume". The tool is a sanitiser, so the copy stays practical.

export const resumeFileNameGenerator = {
  slug: "resume-file-name-generator",
  seoTitle: "What to Name Your Resume File: Format and Examples",
  description:
    "Name your resume FirstName-LastName-Resume.pdf, adding the job title for one role. See good and bad file name examples, what to avoid, and a free generator.",
  keywords: [
    "resume file name generator",
    "resume file name",
    "resume filename",
    "what should i name my resume",
    "best resume file name",
    "cv file name",
    "how to name a resume file",
    "resume naming convention",
    "what to name a resume file",
    "what to name resume file",
    "file name for resume",
    "resume name",
    "resume name example",
    "resume name ideas",
    "naming resume file",
    "cv file name examples",
    "cv naming convention",
  ],
  eyebrow: "Free tool",
  breadcrumbName: "Resume file name generator",
  h1: "What to name your resume file, with examples and a free generator",
  lede:
    "Name it FirstName-LastName-Resume.pdf, and add the job title when you apply for one role: Farirai-Masocha-Software-Engineer-Resume.pdf. Use hyphens, no spaces, no dates, and save it as a PDF. Type yours below to get a clean file name.",
  ctas: [
    { label: "Name my file", href: "#tool" },
    {
      label: "Fix what is inside the file",
      href: "/ats-resume-checker",
      variant: "secondary",
    },
  ],
  tool: "filename",
  howTo: {
    name: "How to name a resume file",
    description:
      "Build a clean, searchable file name for a CV before you upload it.",
    steps: [
      {
        name: "Type your name and role",
        text: "Use the name a recruiter will see on the CV itself, and the job title from the posting rather than your current one.",
      },
      {
        name: "Add the company, optionally",
        text: "Worth doing when you are applying to several roles at one employer, or when a named person asked you to send it directly.",
      },
      {
        name: "Copy the name and rename your file",
        text: "Rename the file before you upload. Some portals rename it again on their end, but the version that reaches a recruiter's inbox is often yours.",
      },
    ],
  },
  faqs: [
    {
      q: "What should I name my resume file?",
      a: "Your name, the role, and the word Resume, joined by hyphens, saved as PDF. For example Farirai-Masocha-Software-Engineer-Resume.pdf. It tells a recruiter whose CV it is and which role it is for without opening it, and it stays readable when it appears in a download link.",
    },
    {
      q: "What is a good file name for a resume?",
      a: "FirstName-LastName-Resume.pdf is a good default. Farirai-Masocha-Resume.pdf says whose CV it is and what the file is, and it reads cleanly in an inbox, a shared folder or a download link. Add the job title when the CV is tailored to one role.",
    },
    {
      q: "Should my resume file name be just my name?",
      a: "Your name alone works, but add Resume or CV. When you send a CV and a cover letter together, Farirai-Masocha.pdf does not say which file is which. Farirai-Masocha-Resume.pdf and Farirai-Masocha-Cover-Letter.pdf do.",
    },
    {
      q: "Should I write Resume or CV in the file name?",
      a: "Use the word the posting uses. Most US and Canadian postings say resume. Most UK, European and academic postings say CV. If the posting uses neither, either one is fine.",
    },
    {
      q: "Should I use hyphens, underscores or spaces?",
      a: "Hyphens by default. Spaces become %20 in a download URL and can trip older upload forms, and underscores disappear when the file name is displayed underlined. Use underscores only when a portal or a recruiter explicitly asks for them.",
    },
    {
      q: "Should I include the company name?",
      a: "Include it when you are applying to more than one role at the same employer, or emailing a named contact directly. Leave it out when you are applying broadly, because the risk is real: sending a file named for one company to a different company is a hard mistake to explain.",
    },
    {
      q: "What should I name my cover letter file?",
      a: "Use the same pattern and end with Cover-Letter instead of Resume: Farirai-Masocha-Software-Engineer-Cover-Letter.pdf. Matching names tell a recruiter the two files belong to the same application.",
    },
    {
      q: "Should I put the date in the file name?",
      a: "No. A date reads as a version number, and an old date makes a current CV look stale even when you rewrote it that morning. Keep dates in the folder name on your own machine if you need them.",
    },
    {
      q: "PDF or DOCX?",
      a: "Send PDF unless the posting asks for a Word document. A PDF keeps your layout on every machine. Some employers ask for DOCX because their process edits or re-formats the file, and when they ask, give them what they asked for. The naming rules are the same either way.",
    },
    {
      q: "Does the file name affect my ATS score?",
      a: "Not the score. Applicant tracking systems parse what is inside the file, not what it is called, and most store it under their own reference anyway. The file name matters for the human side: a recruiter searching their inbox, or scanning a folder of attachments. What is inside the file is a separate job, and the [ATS resume checker](/ats-resume-checker) covers that.",
    },
    {
      q: "What if the portal renames my file on upload?",
      a: "Many do, and you cannot stop it. Name it properly anyway. Plenty of applications still arrive by email, get forwarded to a hiring manager, or get downloaded and saved to a shared drive, and in all three cases your name is the one that sticks.",
    },
  ],
  blocks: [
    { h2: "What should you name your resume file?" },
    {
      p: "**Name it FirstName-LastName-JobTitle-Resume.pdf.** Put your name first, then the job title from the posting, then the word Resume, joined by hyphens. Drop the job title when you send the same CV to many roles.",
    },
    {
      ul: [
        "**Farirai-Masocha-Resume.pdf** when you apply broadly and the role varies.",
        "**Farirai-Masocha-Software-Engineer-Resume.pdf** when you apply for one role.",
        "**Farirai-Masocha-Software-Engineer-Northwind-Resume.pdf** when you apply for several roles at one company, or email a named contact.",
        "**Farirai-Masocha-CV.pdf** when the employer says CV rather than resume, as most UK, European and academic postings do.",
        "**Farirai-Masocha-Software-Engineer-Cover-Letter.pdf** for the cover letter that goes with it.",
      ],
    },
    {
      p: "**Avoid:** resume.pdf on its own, spaces, dates, version words like final or v2, and special characters such as slashes, colons and brackets.",
    },
    {
      p: "FitMyCV uses this same format for every CV and cover letter you download from it, so the file is ready to send without renaming.",
    },

    { h2: "Why the file name is worth thirty seconds" },
    {
      p: "A recruiter's downloads folder holds hundreds of these. **A file called resume.pdf is invisible the moment it lands next to forty others with the same name.** Yours should say who you are and which role it is for, before anyone opens it.",
    },
    {
      p: "It is also the last thing you control before your application leaves your hands. Everything after upload belongs to somebody else's system.",
    },

    { h2: "Resume file name examples that work, and ones that do not" },
    {
      table: {
        head: ["File name", "Verdict", "Why"],
        rows: [
          [
            "Farirai-Masocha-Software-Engineer-Resume.pdf",
            "Best",
            "Name, role, and what the file is. Readable in a URL and in an inbox search.",
          ],
          [
            "Farirai-Masocha-Resume.pdf",
            "Good",
            "Right choice when you are applying broadly and the role varies.",
          ],
          [
            "Farirai_Masocha_Resume.pdf",
            "Fine",
            "Underscores are safe. Use them when a portal or a recruiter asks.",
          ],
          [
            "resume.pdf",
            "Poor",
            "Anonymous the moment it is saved. Collides with every other file.",
          ],
          [
            "Resume final v3 UPDATED.pdf",
            "Poor",
            "Reads as a working draft, and the spaces break download links.",
          ],
          [
            "CV 2019.pdf",
            "Poor",
            "The date makes a current CV look stale before it is opened.",
          ],
          [
            "My CV (2).pdf",
            "Poor",
            "Brackets and spaces are exactly what upload forms mishandle.",
          ],
        ],
      },
    },

    { h2: "Characters to keep out" },
    {
      p: "These break file handling somewhere between your machine, the upload form, and the recruiter's operating system. The tool strips them for you, and tells you when it did.",
    },
    {
      ul: [
        "**Slashes, colons and pipes** ( \\ / : | ) are reserved by Windows, macOS or both.",
        "**Question marks, asterisks and angle brackets** ( ? * < > ) are wildcards or reserved characters in common shells and file systems.",
        "**Quotation marks and apostrophes** are usually fine locally and inconsistent once a form quotes them into a URL.",
        "**Spaces** become %20 in a download link, which turns a tidy name into something unreadable.",
        "**Accented letters** are simplified, so the name survives a system that does not handle them well.",
        "**Emoji and symbols** never belong in a document you are sending to an employer.",
      ],
    },
    {
      callout: {
        title: "Keep your own capitalisation",
        body: "The tool leaves your capitalisation alone rather than title casing over it. People spell their own names, and an automatic rule gets surnames like McDonald, van der Berg and O'Neill wrong more often than it gets them right.",
      },
    },

    { h2: "One naming convention, used every time" },
    {
      ol: [
        "**Pick one separator and stay with it.** Hyphens unless something forces otherwise.",
        "**Lead with your name.** It is the thing a recruiter searches their inbox for.",
        "**Use the posting's job title,** not your current one, so the file matches the role it is answering.",
        "**End with Resume or CV,** whichever word the employer's market uses.",
        "**Leave out dates, version numbers and the words final, draft and updated.** They only ever cost you.",
        "**Keep it short enough to read at a glance.** Roughly eighty characters before the extension, and shorter is better.",
      ],
    },
    {
      p: "Apply the same convention to your cover letter, so the pair arrive looking deliberate: Farirai-Masocha-Software-Engineer-Cover-Letter.pdf.",
    },

    { h2: "How to rename your resume file" },
    {
      ul: [
        "**Windows:** select the file, press F2, type the new name, then press Enter.",
        "**Mac:** select the file in Finder, press Return, type the new name, then press Return again.",
        "**Google Docs:** rename the document first, then choose File, Download, PDF. The download takes the document's title as its file name.",
        "**Microsoft Word:** choose File, Save As, type the name, and pick PDF as the file type.",
      ],
    },
    {
      p: "Keep the .pdf ending when you rename. If it disappears, your computer may stop opening the file as a PDF.",
    },

    { h2: "The file name is the easy part" },
    {
      p: "This page fixes the outside of the document in thirty seconds. It does nothing for what is inside it, and the inside is what decides the application.",
    },
    {
      p: "The next two things worth your time: check which of the posting's terms your CV never mentions with [missing resume keywords](/missing-resume-keywords), then work down the page with the [resume bullet rewriter](/resume-bullet-rewriter).",
    },
    {
      cta: {
        title: "The name is right. Is the CV?",
        body: "Paste the job link and FitMyCV rewrites your CV and cover letter against that posting, keeping your real experience.",
        href: "/tailor-cv-from-job-link",
        label: "Tailor my CV",
      },
    },
  ],
  related: [
    {
      label: "Missing resume keywords",
      href: "/missing-resume-keywords",
      body: "See which of the posting's terms your CV never mentions.",
    },
    {
      label: "Resume headline generator",
      href: "/resume-headline-generator",
      body: "Fix the first line a recruiter reads after they open the file.",
    },
    {
      label: "Free ATS resume checker",
      href: "/ats-resume-checker",
      body: "Score what is inside the document against the posting.",
    },
  ],
};
