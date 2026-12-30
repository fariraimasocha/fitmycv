import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

import BrandLogo from "@/components/BrandLogo";
import { FREE_TOOLS } from "@/lib/free-tools";

// Root-relative hrefs throughout. The footer renders on every page, so bare
// "#features" anchors would dead-end everywhere except the homepage.

// `key` points at landing.footer.links. Free tool labels come from the tool
// catalog and stay English, so they carry a plain `label` instead.
const columns = [
  {
    key: "product",
    links: [
      { key: "tailor", href: "/tailor-cv-from-job-link" },
      { key: "optimizer", href: "/resume-optimizer" },
      { key: "aiCoverLetter", href: "/ai-cover-letter-generator" },
      { key: "coverLetterBuilder", href: "/cover-letter-builder" },
      { key: "pricing", href: "/pricing" },
    ],
  },
  {
    key: "freeTools",
    links: FREE_TOOLS.map(({ label, href }) => ({ label, href })),
  },
  {
    key: "resources",
    links: [
      { key: "blog", href: "/blog" },
      { label: "Remote job boards", href: "/remote-job-boards" },
      { label: "Remote companies", href: "/remote-companies" },
      { key: "atsGuide", href: "/blog/ats-resume-guide" },
      { key: "howToWrite", href: "/how-to-write-a-resume" },
      { key: "tips", href: "/resume-tips" },
      { key: "resumeExamples", href: "/resume-examples" },
      { key: "cvExamples", href: "/cv-examples" },
      { key: "cvTemplates", href: "/cv-templates" },
      { key: "faq", href: "/#faq" },
    ],
  },
  {
    key: "compare",
    links: [
      { key: "jobscan", href: "/jobscan-alternative" },
      { key: "teal", href: "/teal-alternative" },
      { key: "kickresume", href: "/kickresume-alternative" },
      { key: "rezi", href: "/rezi-alternative" },
      { key: "resumeWorded", href: "/resume-worded-alternative" },
      { key: "visualcv", href: "/visualcv-alternative" },
      { key: "enhancv", href: "/enhancv-alternative" },
      { key: "huntr", href: "/huntr-alternative" },
      { key: "tailoredcv", href: "/tailoredcv-alternative" },
      { key: "seekario", href: "/seekario-alternative" },
      { key: "fastapply", href: "/fastapply-alternative" },
      { key: "all", href: "/compare" },
    ],
  },
  {
    key: "atsGuides",
    links: [
      { key: "workday", href: "/workday-resume-format" },
      { key: "greenhouse", href: "/greenhouse-ats-resume" },
      { key: "lever", href: "/lever-ats-resume" },
      { key: "taleo", href: "/taleo-resume-format" },
      { key: "icims", href: "/icims-resume-format" },
    ],
  },
  {
    key: "company",
    links: [
      { key: "employers", href: "/for-employers" },
      { key: "support", href: "/support" },
      { key: "privacy", href: "/privacy-policy" },
      { key: "terms", href: "/terms-and-conditions" },
    ],
  },
  {
    key: "otherApps",
    links: [
      { label: "LinkGenie", href: "https://linkgenie.one" },
      { label: "Payfari", href: "https://payfari.com" },
    ],
  },
];

const SOCIALS = [
  ["GitHub", "https://github.com/fariraimasocha"],
  ["LinkedIn", "https://www.linkedin.com/in/fariraimasocha"],
  ["X", "https://x.com/fariraijames"],
  ["Website", "https://fariraimasocha.co.zw"],
];

const LINK_CLASS =
  "tap-target font-sans text-sm font-semibold text-[var(--landing-ink-soft)] hover:text-[var(--landing-ink)] transition-colors";

function FooterColumn({ heading, links }) {
  const t = useTranslations("landing.footer.links");

  return (
    <div className="mb-10 flex break-inside-avoid flex-col gap-4">
      <h3 className="font-outfit font-bold text-sm text-[var(--landing-ink)]">{heading}</h3>
      <ul className="flex flex-col gap-3">
        {links.map(({ key, label: plainLabel, href }) => {
          const label = key ? t(key) : plainLabel;
          return (
            <li key={href}>
              {href.startsWith("http") ? (
                <a href={href} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
                  {label}
                </a>
              ) : (
                <Link href={href} className={LINK_CLASS}>
                  {label}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// [name, href, badge image, width, height]. These directories only list FitMyCV
// while a visible, followed link to them is on the homepage. LaunchStall checks daily.
const DIRECTORY_BADGES = [
  ["SaaSLineup", "https://saaslineup.com/product/fitmycv?ref=badge", "https://saaslineup.com/badge/fitmycv.svg", 182, 46],
  ["TheDevToolsDir", "https://thedevtoolsdir.com/product/fitmycv?ref=badge", "https://thedevtoolsdir.com/badge/fitmycv.svg", 182, 46],
  ["DailyPings", "https://dailypings.com/p/fitmycv", "https://dailypings.com/badge.svg", 179, 32],
  ["Turbo0", "https://turbo0.com/item/fitmycv", "https://img.turbo0.com/badge-listed-dark.svg", 162, 54],
  ["So Product", "https://soproduct.com", "https://soproduct.com/badages-awards.svg", 184, 54],
  ["NewTool", "https://newtool.site/item/fitmycv?utm_source=fitmycv.link", "https://newtool.site/badges/newtool-light.svg", 210, 54],
  ["ShipOrSleep", "https://shiporsleep.com/", "https://shiporsleep.com/badges/listed-on-shiporsleep.svg", 190, 56],
  ["LaunchStall", "https://launchstall.com", "https://launchstall.com/badge.svg", 220, 54],
  ["ToolDirs", "https://tooldirs.com", "https://tooldirs.com/badge/badge_dark.svg", 171, 54],
  ["MakeItLast", "https://www.makeitla.st/", "https://www.makeitla.st/badge/makeitlast-badge-dark.svg?v=3", 252, 76],
  ["SaaS Cubes", "https://saascubes.com", "https://saascubes.com/images/badges/badge-dark.png", 175, 54],
  ["Webspot", "https://webspot.app", "https://webspot.app/featured-light.svg", 152, 44],
  ["StartupToStartup", "https://startuptostartup.com", "https://startuptostartup.com/badages-awards.svg", 250, 54],
  ["Find Indie Apps", "https://findindieapps.com", "https://findindieapps.com/api/badge/fitmycv?theme=dark", 180, 52],
  ["LookingForTools", "https://lookingfortools.com/projects/fitmycv-6069?utm_source=badge", "https://lookingfortools.com/lookingfortools/images/badges/featured-on-light.svg", 150, 44],
  ["Ailaunch", "https://ailaun.ch/projects/fitmycv-8020?utm_source=badge", "https://ailaun.ch/ailaunch/images/badges/featured-on-light.svg", 150, 44],
  ["ShipLaunch", "https://shiplaun.ch/projects/fitmycv-3083?utm_source=badge", "https://shiplaun.ch/shiplaunch/images/badges/featured-on-light.svg", 150, 44],
  ["SmolFind", "https://smolfind.com/projects/fitmycv-3991?utm_source=badge", "https://smolfind.com/smolfind/images/badges/featured-on-light.svg", 150, 44],
  ["Golanz", "https://golanz.com/projects/fitmycv?utm_source=badge", "https://golanz.com/golanz/images/badges/featured-on-light.svg", 150, 44],
  ["MicroHunts", "https://microhunts.com/projects/fitmycv?utm_source=badge", "https://microhunts.com/microhunts/images/badges/featured-on-light.svg", 150, 44],
  ["LetsLaunch", "https://letslaunch.today/product/fitmycv", "https://letslaunch.today/badge/fitmycv.svg", 250, 54],
  ["Ftify", "https://ftify.com/?ref=badge", "https://ftify.com/badge", 200, 60],
  ["App Stack Builder", "https://appstackbuilder.com", "https://appstackbuilder.com/badge-light.svg", 200, 54],
  ["SwipeToLaunch", "https://swipetolaunch.com/p/fitmycv?ref=badge", "https://swipetolaunch.com/api/badge/fitmycv", 220, 48],
  ["MozoList", "https://mozolist.com/launch/fitmycv", "https://mozolist.com/badge?theme=light", 153, 54],
  ["ToolCurio", "https://toolcurio.com", "https://toolcurio.com/badge-light.png", 400, 108],
  ["ToolIndex", "https://toolindex.net/?ref=badge", "https://toolindex.net/badges/listed-on-toolindex.svg", 200, 54, "nofollow noopener"],
  ["DebutPin", "https://debutpin.com", "https://debutpin.com/brand/badge.svg", 272, 56],
  ["LaunchIt", "https://launchit.fast", "https://launchit.fast/img/launching.svg", 200, 54],
  ["IndieLineup", "https://indielineup.com/product/fitmycv?ref=badge", "https://indielineup.com/badge/fitmycv.svg", 182, 46],
  ["TheMicroSaaSDir", "https://themicrosaasdir.com/product/fitmycv?ref=badge", "https://themicrosaasdir.com/badge/fitmycv.svg", 182, 46],
  ["DropYourURL", "https://dropyoururl.app/p/fitmycv?ref=LyC1NbWwLzNQ_HMu", "https://dropyoururl.app/badge/LyC1NbWwLzNQ_HMu.svg", 168, 48],
  ["WebProjectList", "https://www.webprojectlist.com/", "https://www.webprojectlist.com/static/backlink/webprojectlist_logo.f1f989d69d3a.webp", 40, 40],
  ["AlphaShot", "https://alphashot.com/products/fitmycv?utm_source=alphashot&utm_medium=badge&utm_campaign=embed", "https://alphashot.com/badge/fitmycv.svg", 150, 54],
  ["TechLogHub", "https://techloghub.com/products/fitmycv?utm_source=techloghub_badge&utm_medium=referral&utm_campaign=badge", "https://techloghub.com/badge-dark.svg", 250, 54],
  ["MicroSaaS Directory", "https://microsaasdirectory.com", "https://microsaasdirectory.com/badge-dark.svg", 185, 44],
  ["RankCert", "https://rankcert.com/product/fitmycv", "https://rankcert.com/badge/fitmycv?style=card&theme=light", 240, 64, "nofollow noopener"],
];

export default function Footer({ directoryBadges = false }) {
  const t = useTranslations("landing.footer");
  const r = useTranslations("landing.redesign");
  const h = useTranslations("header");

  return (
    <footer className="public-footer">
      <div className="public-container flex flex-col gap-12">
        {/* Top row */}
        <div className="public-footer-grid">
          {/* Brand col */}
          <div className="flex flex-col gap-4 max-w-[280px]">
            <div className="flex flex-row items-center">
              <BrandLogo size="sm" wordmarkClassName="text-lg" />
            </div>
            <p className="font-sans text-sm text-[var(--landing-ink-soft)] leading-relaxed max-w-[260px]">
              {t("tagline")}
            </p>
            <details className="public-footer-badges">
              <summary>{t("headings.featuredOn")}</summary>
              {/* eslint-disable @next/next/no-img-element -- external badge images */}
              <div className="flex flex-wrap items-center gap-3">
                <a href="https://launchfriday.xyz/launch/fitmycv-6074cc" target="_blank" rel="noopener">
                  <img
                    src="https://launchfriday.xyz/badge.svg"
                    alt="Launching on LaunchFriday"
                    width="200"
                    height="54"
                    loading="lazy"
                  />
                </a>
                <a href="https://findly.tools/fitmycv?utm_source=fitmycv" target="_blank" rel="nofollow noopener noreferrer">
                  <img
                    src="https://findly.tools/badges/findly-tools-badge-dark.svg"
                    alt="Featured on Findly.tools"
                    width="175"
                    height="55"
                    loading="lazy"
                  />
                </a>
                <a href="https://nicklaunches.com/products/fitmycv/" target="_blank" rel="nofollow noopener">
                  <img
                    src="https://nicklaunches.com/badges/featured-dark.png"
                    alt="FitMyCV on Nick Launches"
                    width="244"
                    height="56"
                    loading="lazy"
                  />
                </a>
                <a href="https://ufind.best/products/tailor-your-cv-to-any-job-link" target="_blank" rel="nofollow noopener">
                  <img
                    src="https://ufind.best/badges/ufind-best-badge-dark.svg"
                    alt="Featured on ufind.best"
                    width="150"
                    loading="lazy"
                  />
                </a>
                <a
                  href="https://saasearch.io/product/fitmycv?utm_source=badge&utm_medium=referral&utm_campaign=featured_badge&ref=saasearch"
                  target="_blank"
                  rel="nofollow noopener"
                >
                  <img
                    src="https://saasearch.io/api/badge/fitmycv?theme=dark"
                    alt="Featured on SaaSearch"
                    className="h-12 w-auto"
                    loading="lazy"
                  />
                </a>
                <a href="https://peerpush.com/p/fitmycv" target="_blank" rel="nofollow noopener">
                  <img
                    src="https://peerpush.com/p/fitmycv/badge.png"
                    alt="FitMyCV on PeerPush"
                    width="230"
                    height="65"
                    loading="lazy"
                    className="h-auto w-57.5"
                  />
                </a>
                <a href="https://twelve.tools" target="_blank" rel="nofollow noopener">
                  <img
                    src="https://twelve.tools/badge2-dark.svg"
                    alt="Featured on Twelve Tools"
                    width="148"
                    height="40"
                    loading="lazy"
                  />
                </a>
                <a href="https://saascity.io" target="_blank" rel="nofollow noopener">
                  <img
                    src="https://saascity.io/badges/featured-dark.svg"
                    alt="Featured on SaaSCity"
                    width="150"
                    height="54"
                    loading="lazy"
                  />
                </a>
                <a href="https://startupfa.me/s/fitmycv?utm_source=fitmycv.link" target="_blank" rel="nofollow noopener">
                  <img
                    src="https://startupfa.me/badges/featured-badge.webp"
                    alt="FitMyCV - Featured on Startup Fame"
                    width="171"
                    height="54"
                    loading="lazy"
                  />
                </a>
                <a href="https://dofollow.tools" target="_blank" rel="nofollow noopener">
                  <img
                    src="https://dofollow.tools/badge/badge_dark.svg"
                    alt="Featured on Dofollow.Tools"
                    width="200"
                    height="54"
                    loading="lazy"
                  />
                </a>
                <a href="https://www.showmysites.com" target="_blank" rel="noopener">
                  <img
                    src="https://www.showmysites.com/static/backlink/blue_border.webp"
                    alt="ShowMySites Badge"
                    width="200"
                    height="60"
                    loading="lazy"
                  />
                </a>
                <a
                  href="https://launched.tools/tools/fitmycv"
                  target="_blank"
                  rel="noopener"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 8,
                    background: "#15170F",
                    border: "1px solid #D4D7C9",
                    borderRadius: 10,
                    padding: "8px 12px",
                    textDecoration: "none",
                    fontFamily: "sans-serif",
                  }}
                >
                  <span
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: 6,
                      background: "#C6F94E",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <svg width="13" height="13" viewBox="128 120 264 264">
                      <path d="M214 120 L392 120 L392 298 Z" fill="#15170F" />
                      <path d="M156 356 L322 190" stroke="#15170F" strokeWidth={78} fill="none" />
                    </svg>
                  </span>
                  <span style={{ display: "flex", flexDirection: "column", lineHeight: 1.2 }}>
                    <span style={{ fontWeight: 700, fontSize: 12, color: "#F5F6F0" }}>Featured on launched.tools</span>
                    <span style={{ fontSize: 10, color: "#878C79" }}>REVIEWED ✓</span>
                  </span>
                </a>
              </div>
              {/* eslint-enable @next/next/no-img-element */}
            </details>
          </div>

          <div className="public-footer-links">
            {columns.filter((column) => ["product", "freeTools", "resources", "company"].includes(column.key)).map((column) => (
              <div key={column.key}>
                <FooterColumn heading={t(`headings.${column.key}`)} links={column.key === "product" ? [{ label: h("howItWorks"), href: "/how-it-works" }, { label: r("tracker"), href: "/job-tracker" }, ...column.links] : column.links} />
              </div>
            ))}
          </div>
        </div>

        <details className="public-footer-more"><summary>{r("resources")}</summary><div className="grid gap-8 pt-6 sm:grid-cols-3">{columns.filter((column) => ["compare", "atsGuides", "otherApps"].includes(column.key)).map((column) => <FooterColumn key={column.key} heading={t(`headings.${column.key}`)} links={column.links} />)}</div></details>

        {directoryBadges && (
          <ul className="flex flex-wrap items-center gap-3">
            {DIRECTORY_BADGES.map(([name, href, src, width, height, rel = "noopener"]) => (
              <li key={name}>
                <a href={href} target="_blank" rel={rel} className="block">
                  {/* eslint-disable-next-line @next/next/no-img-element -- external badge image */}
                  <img src={src} alt={`${name} badge`} width={width} height={height} loading="lazy" className="h-9 w-auto" />
                </a>
              </li>
            ))}
            {/* HoTools checks for a text link, it has no badge image */}
            <li>
              <a href="https://hotools.com/" title="HoTools - Online Tools Directory" target="_blank" rel="noopener" className={LINK_CLASS}>
                HoTools
              </a>
            </li>
          </ul>
        )}

        {/* Bottom row */}
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center w-full border-t border-[var(--landing-line)] gap-4 pt-6">
          <p className="font-sans text-sm text-[var(--landing-ink-soft)]">
            {t("rights")}
          </p>
          <ul className="flex gap-5">
            {SOCIALS.map(([label, href]) => (
              <li key={label}>
                <a href={href} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </footer>
  );
}
