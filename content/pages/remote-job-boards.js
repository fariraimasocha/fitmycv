// Page object for /remote-job-boards. Rendered by
// app/(site)/remote-job-boards/page.jsx, which adds the board directory under
// the intro, so it is not in MARKETING_PAGES.

export const remoteJobBoards = {
  slug: "remote-job-boards",
  seoTitle: "Remote Job Sites and Boards: A Checked Directory",
  description:
    "The remote job sites and boards worth checking: general, tech, data, design, regional, freelance and free. Every link checked, with what each one is best for.",
  keywords: [
    "remote job sites",
    "remote job boards",
    "best remote job boards",
    "free remote job sites",
    "work from anywhere jobs",
    "remote jobs worldwide",
    "where to find remote jobs",
    "remote work job board",
    "remote jobs directory",
    "remote job search",
  ],
  eyebrow: "Remote work directory",
  // The directory is the page, so the hero stays short and it shows on the first screen.
  compactHero: true,
  breadcrumbName: "Remote job boards",
  h1: "The remote job sites worth checking",
  lede:
    "Every site and board below was opened and checked in December 2026. Filter by the kind of work you want, find a role, then bring it to FitMyCV and tailor your CV to it.",
  blocks: [
    { h2: "How to use a remote job board" },
    {
      p: "A board is only a starting point. What you do with the posting decides whether you get an interview.",
    },
    {
      ol: [
        "**Pick two or three boards, not ten.** One broad board for volume, one board for your field, and an aggregator if you want coverage. Checking ten boards a day burns the time you need for applications.",
        "**Read the posting for the location rule.** Remote often means remote within one country or one time zone. The posting usually says, and a role you cannot legally do from where you live is not a match.",
        "**Save the posting before it closes.** [Save it as a PDF](/save-job-posting-as-pdf) the day you apply, so you still have the requirements when the interview comes.",
        "**Check the company's own careers page.** If the role is not there, it may be closed or reposted by an aggregator. [Check the ATS](/ats) behind the link if you want to see where the application really goes.",
        "**Tailor before you send.** Paste the posting and your CV into [the job match checker](/resume-job-match-checker) to see which required terms your CV is missing.",
      ],
    },
    { h2: "What a good remote listing includes" },
    {
      ul: [
        "A location rule that names countries or time zones, not just remote.",
        "A salary range, or at least a clear contract type.",
        "The company's own apply link, not only a repost.",
        "A posting date. Remote boards fill with stale listings, and an old posting is often a filled role.",
      ],
    },
    {
      p: "Our [ghost job checker](/ghost-job-checker) helps when a posting looks too good or too old to trust.",
    },
    { h2: "Remote, worldwide, or work from anywhere?" },
    {
      p: "Most postings that say remote mean remote within a country or a time zone. Fully worldwide roles are rarer, because hiring across borders brings tax and payroll rules that many companies avoid.",
    },
    {
      ul: [
        "**Remote** usually means you skip the office, not the country. Read the location line before you apply.",
        "**Work from anywhere** is the strongest claim. Check that the company can actually employ someone in your country.",
        "**If the posting is silent,** ask about the location rule and the time zone overlap before the interview.",
      ],
    },
  ],
  faqs: [
    {
      q: "What is the best remote job board?",
      a: "There is no single best one. Broad boards like We Work Remotely have the most volume, niche boards have fewer but closer matches, and aggregators collect from everywhere at the cost of more noise. Start with one broad board, one board for your field, and the company career pages themselves.",
    },
    {
      q: "Are remote job boards free?",
      a: "Most are free for candidates. A few, like Daily Remote, charge a membership to view and apply to listings. The directory says so where it is true.",
    },
    {
      q: "How do I know a remote job is real?",
      a: "Open the company's own careers page and find the same role there. Check that the posting has a date, a location rule and a real apply flow. If a board lists a role the company does not, treat it as noise.",
    },
    {
      q: "Do I need a different CV for remote jobs?",
      a: "The same rules apply: match the words of the posting and show outcomes. Remote postings often ask for specific tools, async writing and time zone overlap. Show those where you truly have them, and leave them out where you do not.",
    },
    {
      q: "What are the best remote job sites?",
      a: "It depends on your field. We Work Remotely, Remote OK, Remotive and Working Nomads have the most volume, niche sites like PyJobs or Dribbble Jobs go deeper in one field, and aggregators collect from all of them. The directory above sorts them by category so you can pick two or three.",
    },
    {
      q: "Are there really work from anywhere jobs?",
      a: "Some, but fewer than the phrase suggests. Most remote jobs are limited to one country or a set of countries for tax and payroll reasons. A work from anywhere posting should still explain how it pays you in your country. If it does not, ask.",
    },
    {
      q: "Which remote job sites are free?",
      a: "Almost all of the sites in this directory are free for job seekers. Daily Remote and Virtual Vocations charge a membership for full listings, and their cards say so. Use the Free only filter to hide them.",
    },
    {
      q: "Why does FitMyCV run its own remote job board?",
      a: "Because we wanted a board with no aggregators in it: every role on /jobs comes from an employer's own hiring system, and the company behind it is a real employer page. You can read a role there and tailor your CV to it in one step.",
    },
  ],
  related: [
    {
      label: "Remote jobs from company career pages",
      href: "/jobs",
      body: "Our own board: postings pulled from employers' hiring systems, no aggregators.",
    },
    {
      label: "Remote companies",
      href: "/remote-companies",
      body: "Over 200 companies with remote teams, each with its careers link.",
    },
    {
      label: "Tailor your CV from a job link",
      href: "/tailor-cv-from-job-link",
      body: "Paste a posting and get a CV matched to it.",
    },
  ],
};
