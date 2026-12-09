import Link from "next/link";
import { ArrowRightIcon, CaretRightIcon } from "@phosphor-icons/react/dist/ssr";

import Header from "@/components/Header";
import Footer from "@/components/landing/Footer";
import CTABand from "@/components/landing/CTABand";
import Blocks from "@/components/content/Blocks";
import FaqSection from "@/components/content/FaqSection";
import KeywordChecker from "@/components/tools/KeywordChecker";
import JobMatchChecker from "@/components/tools/JobMatchChecker";
import InterviewQuestionsGenerator from "@/components/tools/InterviewQuestionsGenerator";
import SkillsSectionGenerator from "@/components/tools/SkillsSectionGenerator";
import BulletRewriter from "@/components/tools/BulletRewriter";
import HeadlineGenerator from "@/components/tools/HeadlineGenerator";
import FileNameGenerator from "@/components/tools/FileNameGenerator";
import SummaryGenerator from "@/components/tools/SummaryGenerator";
import LinkedInUrlFormatter from "@/components/tools/LinkedInUrlFormatter";
import DutiesToBullets from "@/components/tools/DutiesToBullets";
import CvFormatChecker from "@/components/tools/CvFormatChecker";
import WeakWordsChecker from "@/components/tools/WeakWordsChecker";
import GapExplainer from "@/components/tools/GapExplainer";
import JobPostingSaver from "@/components/tools/JobPostingSaver";
import AtsLookup from "@/components/tools/AtsLookup";
import LinkedInProfileChecker from "@/components/tools/LinkedInProfileChecker";
import LetterFromCvGenerator from "@/components/tools/LetterFromCvGenerator";
import KeywordsGenerator from "@/components/tools/KeywordsGenerator";
import IntroAnswerGenerator from "@/components/tools/IntroAnswerGenerator";
import InterviewerQuestionsGenerator from "@/components/tools/InterviewerQuestionsGenerator";
import GhostJobChecker from "@/components/tools/GhostJobChecker";
import JsonLd from "@/components/JsonLd";
import {
  breadcrumbSchema,
  faqSchema,
  howToSchema,
} from "@/lib/seo";
import { softwareApplicationSchema } from "@/lib/structured-data";

// Tools that own their whole component. Anything not listed here is a mode
// of the shared KeywordChecker.
const TOOL_COMPONENTS = {
  "job-match": JobMatchChecker,
  bullet: BulletRewriter,
  headline: HeadlineGenerator,
  filename: FileNameGenerator,
  summary: SummaryGenerator,
  link: LinkedInUrlFormatter,
  duties: DutiesToBullets,
  "cv-format": CvFormatChecker,
  "weak-words": WeakWordsChecker,
  gap: GapExplainer,
  "job-save": JobPostingSaver,
  "ats-lookup": AtsLookup,
  "linkedin-profile": LinkedInProfileChecker,
  "letter-from-cv": LetterFromCvGenerator,
  "keywords-generator": KeywordsGenerator,
  interview: InterviewQuestionsGenerator,
  skills: SkillsSectionGenerator,
  "intro-answer": IntroAnswerGenerator,
  "interviewer-questions": InterviewerQuestionsGenerator,
  "ghost-job": GhostJobChecker,
};

const PRODUCT_SLUGS = new Set([
  "resume-job-match-checker",
  "missing-resume-keywords",
  "resume-bullet-rewriter",
  "resume-headline-generator",
  "linkedin-profile-checker",
  "resume-file-name-generator",
  "ats-resume-checker",
  "cv-checker",
  "job-application-letter-generator",
  "resume-keywords-generator",
  "free-ats-keyword-checker",
  "resume-optimizer",
  "ai-cover-letter-generator",
  "cover-letter-builder",
  "cv-format-checker",
  "resume-weak-words-checker",
  "employment-gap-explanation-generator",
  "save-job-posting-as-pdf",
  "ats",
  "job-requirements-checker",
  "tell-me-about-yourself-answer",
  "questions-to-ask-interviewer",
  "ghost-job-checker",
]);

const formatUpdated = (iso) =>
  new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

/**
 * Shared shell for the data-driven marketing pages in `content/pages`.
 * Every page gets the same hero, prose column, FAQ block, internal-link rail,
 * and schema stack, so a new landing page is a content file, not a layout.
 */
export default function MarketingPage({ page, children, hideHero = false, locale = "en" }) {
  const {
    slug,
    eyebrow,
    h1,
    lede,
    ctas = [],
    tool,
    toolProps,
    blocks = [],
    faqs = [],
    faqHeading,
    related = [],
    howTo,
    breadcrumbName,
    updated,
    ui = {},
    // Tool pages put the tool in the first screen: smaller hero, less
    // padding, so the first step is visible without scrolling.
    compactHero: compactHeroFlag,
  } = page;
  const compactHero = compactHeroFlag ?? Boolean(tool);

  // Translated pages pass their locale and labels. English keeps its URLs.
  const prefix = locale === "en" ? "" : `/${locale}`;
  const homePath = prefix || "/";
  const pagePath = `${prefix}/${slug}`;

  const ToolComponent = tool ? TOOL_COMPONENTS[tool] : null;

  return (
    <div className="landing-root min-h-screen">
      <Header />
      {/* English content under /ar stays left to right. A translated page follows <html dir>. */}
      <main dir={locale === "en" ? "ltr" : undefined}>
        {/* On a compact tool page the hero and tool fill at least one screen,
            so the article below never shows in the first view. It stays in
            the page for search. */}
        <div className={compactHero && tool ? "min-h-dvh" : undefined}>
        {/* Hero. Template pages hide the headline and pass it to the gallery
            below, so they only need a compact breadcrumb band here. */}
        <section
          className={`relative isolate overflow-hidden px-5 sm:px-10 lg:px-16 xl:px-24 ${
            hideHero
              ? "pb-4 pt-24"
              : compactHero
                ? "pb-9 pt-10 sm:pt-14"
                : "pb-10 pt-24 sm:pb-16 sm:pt-32"
          }`}
        >
          <div className="landing-container flex flex-col items-center text-center">
            <nav
              aria-label="Breadcrumb"
              className={`flex flex-wrap items-center justify-center gap-1.5 text-xs font-bold text-[var(--landing-ink-soft)] ${
                hideHero ? "mb-0" : compactHero ? "mb-4" : "mb-6 sm:mb-8"
              }`}
            >
              <Link href={homePath} className="hover:text-[var(--landing-ink)]">
                {ui.home || "Home"}
              </Link>
              <CaretRightIcon size={11} aria-hidden="true" />
              <span className="text-[var(--landing-ink)]">
                {breadcrumbName || h1}
              </span>
            </nav>

            {hideHero ? null : eyebrow && compactHero ? (
              <span className="landing-eyebrow-plain text-[var(--landing-accent)]">{eyebrow}</span>
            ) : eyebrow ? (
              <span className="landing-eyebrow">
                <span
                  className="h-2 w-2 rounded-full bg-[var(--landing-primary)]"
                  aria-hidden="true"
                />
                {eyebrow}
              </span>
            ) : null}

            {hideHero ? null : (
              <h1
                className={
                  compactHero
                    ? "mt-4 max-w-3xl font-outfit text-4xl font-semibold leading-none tracking-tight text-balance text-[var(--landing-ink)] sm:text-5xl"
                    : "public-product-title mt-6 max-w-4xl"
                }
              >
                {h1}
              </h1>
            )}

            {hideHero ? null : (
              <p
                className={
                  compactHero
                    ? "mt-4 max-w-160 text-base leading-normal text-pretty text-[var(--landing-ink-soft)] sm:text-lg"
                    : "public-hero-description"
                }
              >
                {lede}
              </p>
            )}

            {/* Comparison pages quote competitor prices, so they say when they were checked. */}
            {!hideHero && updated ? (
              <p className="mt-4 text-sm text-[var(--landing-ink-soft)]">
                Updated <time dateTime={updated}>{formatUpdated(updated)}</time>
              </p>
            ) : null}

            {/* On a tool page the tool is the action. Its result hands off to
                the tailor, so a CTA here would only compete with it. */}
            {!hideHero && !tool && ctas.length ? (
              <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
                {ctas.map(({ label, href, variant = "primary" }) => (
                  <Link
                    key={href}
                    href={href}
                    className={`${
                      variant === "primary"
                        ? "landing-primary-btn group"
                        : "landing-secondary-btn"
                    } min-w-[200px] font-outfit text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--landing-primary-dark)] focus-visible:ring-offset-2`}
                  >
                    {label}
                    {variant === "primary" ? (
                      <ArrowRightIcon
                        size={17}
                        aria-hidden="true"
                        className="transition-transform duration-200 group-hover:translate-x-0.5"
                      />
                    ) : null}
                  </Link>
                ))}
              </div>
            ) : null}
          </div>
        </section>

        {/* Interactive tool */}
        {tool ? (
          <section id="tool" className="scroll-mt-24 px-5 pb-8 sm:px-10 sm:pb-12 lg:px-16 xl:px-24">
            <div className="mx-auto w-full max-w-3xl">
              {ToolComponent ? (
                <ToolComponent {...toolProps} />
              ) : (
                <KeywordChecker mode={tool} />
              )}
            </div>
          </section>
        ) : null}
        </div>

        {/* Page-specific sections (template galleries, example grids, …) */}
        {children}

        {/* Prose */}
        {blocks.length ? (
          <section className="px-5 pb-8 pt-14 sm:px-10 lg:px-16 xl:px-24">
            <div
              className={`mx-auto w-full max-w-3xl ${
                compactHero ? "border-t border-[var(--landing-line)] pt-14" : ""
              }`}
            >
              <Blocks blocks={blocks} />
            </div>
          </section>
        ) : null}

        {faqs.length ? (
          <FaqSection faqs={faqs} heading={faqHeading || ui.faqHeading || "Frequently asked questions"} />
        ) : null}

        {/* Internal-link rail, every page links out to at least two others. */}
        {related.length ? (
          <section className="landing-section-tight px-5 sm:px-10 lg:px-16 xl:px-24">
            <div className="landing-container">
              <h2 className="landing-section-title text-center text-3xl sm:text-4xl">
                {ui.related || "Where to go next"}
              </h2>
              <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {related.map(({ label, href, body }) => (
                  <Link
                    key={href}
                    href={href}
                    className="landing-card landing-lift group flex flex-col gap-2 rounded-2xl p-6"
                  >
                    <span className="font-outfit text-base font-extrabold text-[var(--landing-ink)]">
                      {label}
                    </span>
                    <span className="text-sm leading-6 text-[var(--landing-ink-soft)]">
                      {body}
                    </span>
                    <span className="mt-1 inline-flex items-center gap-1.5 font-outfit text-xs font-extrabold uppercase tracking-[0.12em] text-[var(--landing-primary-dark)]">
                      {ui.open || "Open"}
                      <ArrowRightIcon
                        size={12}
                        weight="bold"
                        aria-hidden="true"
                        className="transition-transform duration-200 group-hover:translate-x-0.5"
                      />
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        <CTABand />
      </main>
      <Footer />

      {faqs.length ? <JsonLd data={faqSchema(faqs)} /> : null}
      {howTo ? <JsonLd data={howToSchema(howTo)} /> : null}
      {PRODUCT_SLUGS.has(slug) ? (
        <JsonLd data={softwareApplicationSchema} />
      ) : null}
      <JsonLd
        data={breadcrumbSchema([
          { name: ui.home || "Home", path: homePath },
          { name: breadcrumbName || h1, path: pagePath },
        ])}
      />
    </div>
  );
}
