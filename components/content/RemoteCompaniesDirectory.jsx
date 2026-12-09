import Link from "next/link";
import { ArrowUpRightIcon } from "@phosphor-icons/react/dist/ssr";

import SiteLogo from "@/components/content/SiteLogo";
import { REMOTE_COMPANIES, REMOTE_COMPANIES_CHECKED_ON } from "@/content/remote-companies";
import { ATS_COMPANIES } from "@/content/ats-companies";
import { getAtsVendor } from "@/lib/ats-detect";

const atsPageSlugs = new Set(ATS_COMPANIES.map((company) => company.slug));

// Letters in order, with the companies under each. A name that starts with a
// digit ("10up", "15Five", "1Password") lands under "#".
const letterOf = (name) => {
  const first = name.trim()[0]?.toUpperCase() ?? "#";
  return /[A-Z]/.test(first) ? first : "#";
};

const groups = [...REMOTE_COMPANIES]
  .sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }))
  .reduce((acc, company) => {
    const letter = letterOf(company.name);
    let group = acc.find((g) => g.letter === letter);
    if (!group) acc.push((group = { letter, companies: [] }));
    group.companies.push(company);
    return acc;
  }, []);

const checkedOn = new Date(`${REMOTE_COMPANIES_CHECKED_ON}T00:00:00Z`).toLocaleDateString("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const BADGE =
  "relative z-10 inline-flex items-center rounded-full bg-[var(--landing-paper-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--landing-ink-soft)] transition-colors hover:bg-[var(--landing-primary-soft)] hover:text-[var(--landing-ink)]";

const hostOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

function CompanyCard({ company }) {
  const vendor = company.ats ? getAtsVendor(company.ats) : null;
  const hasGuide = atsPageSlugs.has(company.slug);
  return (
    <li className="landing-card landing-lift group relative flex min-w-0 items-center gap-3 rounded-xl p-3.5">
      <SiteLogo url={company.careersUrl} name={company.name} />
      <div className="min-w-0 flex-1">
        {/* The careers link covers the card. The badges sit above it so they stay their own links. */}
        <a
          href={company.careersUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="block truncate font-outfit text-[15px] font-extrabold leading-tight text-[var(--landing-ink)] after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-[var(--landing-primary)]"
        >
          {company.name}
        </a>
        <span className="mt-0.5 block truncate text-xs text-[var(--landing-ink-faint)]">
          {hostOf(company.careersUrl)}
        </span>
        {vendor || hasGuide ? (
          <span className="mt-2 flex flex-wrap gap-1.5">
            {vendor ? (
              <a href={company.evidenceUrl} target="_blank" rel="noopener noreferrer" className={BADGE}>
                Hires on {vendor.name}
              </a>
            ) : null}
            {hasGuide ? (
              <Link href={`/ats/${company.slug}`} className={BADGE}>
                ATS guide
              </Link>
            ) : null}
          </span>
        ) : null}
      </div>
      <ArrowUpRightIcon
        size={15}
        aria-hidden="true"
        className="shrink-0 self-start text-[var(--landing-ink-faint)] transition-[color,transform] duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[var(--landing-ink)]"
      />
    </li>
  );
}

const anchor = (letter) => `companies-${letter === "#" ? "num" : letter}`;

// Directory under /remote-companies. Static on purpose: every company is in
// the HTML, so the page works for search and for readers alike.
export default function RemoteCompaniesDirectory() {
  const onAts = REMOTE_COMPANIES.filter((company) => company.ats);

  return (
    <div className="landing-container grid gap-8 lg:grid-cols-[15rem_1fr] lg:gap-10">
      <aside className="flex min-w-0 flex-col gap-5 lg:sticky lg:top-24 lg:self-start">
        <div className="landing-card rounded-2xl p-5">
          <p className="font-outfit text-3xl font-extrabold tabular-nums text-[var(--landing-ink)]">
            {REMOTE_COMPANIES.length}
          </p>
          <p className="text-sm text-[var(--landing-ink-soft)]">companies with a careers link</p>
          <p className="mt-4 border-t border-[var(--landing-line)] pt-4 text-xs leading-5 text-[var(--landing-ink-faint)]">
            Links checked on {checkedOn}. {onAts.length} land on a hiring system we can read.
          </p>
        </div>

        <nav aria-label="Jump to letter">
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--landing-ink-faint)]">
            Jump to
          </p>
          <div className="grid grid-cols-9 gap-1 sm:grid-cols-[repeat(14,minmax(0,1fr))] lg:grid-cols-6">
            {groups.map(({ letter }) => (
              <a
                key={letter}
                href={`#${anchor(letter)}`}
                className="flex aspect-square items-center justify-center rounded-md text-xs font-bold text-[var(--landing-ink-soft)] transition-colors hover:bg-[var(--landing-primary)] hover:text-[var(--landing-on-primary)]"
              >
                {letter}
              </a>
            ))}
          </div>
        </nav>
      </aside>

      <div className="flex min-w-0 flex-col gap-12">
        {groups.map(({ letter, companies }) => (
          <section key={letter} id={anchor(letter)} className="landing-reveal scroll-mt-24">
            <div className="mb-4 flex items-center gap-3">
              <h2 className="font-outfit text-xl font-extrabold text-[var(--landing-ink)]">{letter}</h2>
              <span className="h-px flex-1 bg-[var(--landing-line)]" aria-hidden="true" />
              <span className="text-xs font-semibold tabular-nums text-[var(--landing-ink-faint)]">
                {companies.length}
              </span>
            </div>
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {companies.map((company) => (
                <CompanyCard key={company.slug} company={company} />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
