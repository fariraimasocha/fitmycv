// Page object for /remote-companies. Rendered by
// app/(site)/remote-companies/page.jsx, which adds the company directory under
// the intro, so it is not in MARKETING_PAGES.

export const remoteCompanies = {
  slug: "remote-companies",
  seoTitle: "Remote First Companies: A Directory of Remote Employers",
  description:
    "Over 200 remote first companies and companies that hire remotely, each with its careers link. Find a remote employer, then tailor your CV to its postings.",
  keywords: [
    "remote first companies",
    "remote companies",
    "companies that hire remotely",
    "fully remote companies",
    "remote first company list",
    "remote friendly companies",
    "distributed companies",
    "companies with remote jobs",
    "remote work companies",
  ],
  eyebrow: "Remote work directory",
  // The directory is the page, so the hero stays short and it shows on the first screen.
  compactHero: true,
  breadcrumbName: "Remote companies",
  h1: "Remote first companies and remote-friendly employers",
  lede:
    "Over 200 companies that hire remotely, adapted from the awesome-remote-job community list. Some are fully remote, some have offices and remote teams. Every link was opened and checked in December 2026.",
  blocks: [
    { h2: "What remote DNA means here" },
    {
      p: "This directory adapts the remote DNA section of [awesome-remote-job](https://github.com/lukasz-madon/awesome-remote-job), a community maintained list. Remote DNA is the list's term for companies that treat distributed work as part of how they operate. It is not our audit of each company's policy, and policies change. The company's own careers page and the posting are the source of truth.",
    },
    { h2: "Remote first, remote friendly, or hybrid?" },
    {
      p: "Remote first means the company runs on remote work: decisions are written down, meetings happen online, and there may be no office at all. Remote friendly means offices exist and some teams work remotely. Hybrid sits between the two. This directory mixes all three, because the community list groups them together, so read the posting's location rule for the role you want.",
    },
    { h2: "How to use this directory" },
    {
      ol: [
        "**Find a company you want to work for.** The list is alphabetical, so jump by letter.",
        "**Open its careers link.** That is the link the company gave the list, and the closest thing to the source.",
        "**Save the posting you like.** [Keep it as a PDF](/save-job-posting-as-pdf) before the role closes.",
        "**Check the hiring system.** [Paste the apply link](/ats) to see if it runs on Greenhouse, Lever, Workday or another ATS, then read the matching CV guide.",
        "**Tailor your CV to the posting.** [Paste the job link](/tailor-cv-from-job-link) and FitMyCV rewrites your CV for that role and company.",
      ],
    },
    {
      take: {
        claim: "A company's remote policy lives in its postings, not in a list.",
        body: "Directories go stale and policies change, so treat a company name here as a lead, not a promise. Read the posting's location rule and the company's careers page before you invest in an application.",
      },
    },
    {
      cta: {
        title: "Ready with a posting?",
        body: "Paste the job link and get a CV matched to the role, with the missing keywords listed.",
        href: "/tailor-cv-from-job-link",
        label: "Tailor my CV",
        secondary: { href: "/jobs", label: "Or browse remote jobs first" },
      },
    },
  ],
  faqs: [
    {
      q: "What is a remote company?",
      a: "A company where remote work is normal, not an exception. Some are fully remote with no office, some have offices and distributed teams, and some hire remote only in certain countries. The posting tells you which applies to a given role.",
    },
    {
      q: "What are remote first companies?",
      a: "Companies that run on remote work by default: no office requirement, written communication, and hiring across locations. Many of the companies in this directory fit that description, and some are remote friendly instead, with offices and remote teams.",
    },
    {
      q: "Which companies hire remotely?",
      a: "The list below covers over 200 of them, from Automattic and GitLab to Buffer and Zapier. It comes from the awesome-remote-job community list, and every careers link was checked. The company's own careers page is the final word on a given role.",
    },
    {
      q: "Is every company here fully remote?",
      a: "No. The community list groups them as having remote DNA, which covers fully remote companies and companies with large remote teams. Check the company's careers page for the role you want.",
    },
    {
      q: "How do I apply to a remote company?",
      a: "Go to its careers link, find a role that matches your skills and location, save the posting, and tailor your CV to it. Remote employers read the same ATS-transformed text as everyone else, so keep the CV one column with standard headings.",
    },
    {
      q: "What do the ATS badges mean?",
      a: "The badge means the careers link landed on a hiring system we can read, such as Workable or Lever, when we checked. Click it to see the employer's board. Most companies here run their careers pages on their own sites instead.",
    },
    {
      q: "Do these companies have open jobs right now?",
      a: "The directory cannot promise that. Openings change daily and many of these links are general careers pages. Our own remote job board pulls current postings from company hiring systems, so check there too.",
    },
  ],
  related: [
    {
      label: "Remote job boards",
      href: "/remote-job-boards",
      body: "A checked directory of boards, from general to regional and niche.",
    },
    {
      label: "Remote jobs from company career pages",
      href: "/jobs",
      body: "Current postings pulled from employers' hiring systems.",
    },
    {
      label: "Which ATS does a company use?",
      href: "/ats",
      body: "Paste a job link and see the hiring system behind it.",
    },
  ],
};
