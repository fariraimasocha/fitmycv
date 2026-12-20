import { getTranslations } from "next-intl/server";
import {
  ArrowRightIcon,
  BriefcaseIcon,
  CheckCircleIcon,
  EnvelopeSimpleIcon,
  MagnifyingGlassIcon,
  TargetIcon,
} from "@phosphor-icons/react/dist/ssr";
import Header from "@/components/Header";
import Footer from "@/components/landing/Footer";
import JsonLd from "@/components/JsonLd";
import { localeAlternates, pageMetadata } from "@/lib/seo";
import { SUPPORT_EMAIL } from "@/lib/site";
import { webPageSchema } from "@/lib/structured-data";

const PATH = "/for-employers";

const OFFER = [
  { key: "reach", icon: MagnifyingGlassIcon },
  { key: "fit", icon: TargetIcon },
  { key: "direct", icon: EnvelopeSimpleIcon },
];

const HOW = ["send", "list", "apply"];

export async function generateMetadata({ params }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "pages.forEmployers.meta" });
  const alternates = localeAlternates(locale, PATH);
  const base = pageMetadata({
    absoluteTitle: t("title"),
    description: t("description"),
    path: alternates.canonical,
    image: "/social-preview.jpg?v=2",
  });
  return { ...base, alternates };
}

export default async function ForEmployersPage({ params }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "pages.forEmployers" });
  const mailto = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("Hiring with FitMyCV")}`;

  return (
    <div className="landing-root public-redesign min-h-screen">
      <Header />
      <main id="main-content">
        <section className="public-section public-product-hero">
          <div className="public-container public-story">
            <div className="public-story-copy">
              <p className="public-eyebrow">{t("eyebrow")}</p>
              <h1 className="public-product-title">
                {t("titleStart")} <em>{t("titleHighlight")}</em>
              </h1>
              <p className="public-copy">{t("intro")}</p>
              <ul className="public-benefits">
                {OFFER.map(({ key }) => (
                  <li key={key}>{t(`benefits.${key}`)}</li>
                ))}
              </ul>
              <a href={mailto} className="landing-primary-btn feature-cta">
                {t("ctaPrimary")}
                <ArrowRightIcon size={18} aria-hidden="true" className="rtl:-scale-x-100" />
              </a>
            </div>

            {/* An example listing, not a screenshot and not a number we cannot back. */}
            <div
              aria-hidden="true"
              className="rounded-[24px] border border-[var(--landing-line)] bg-[var(--landing-surface)] p-6 sm:p-7"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="rounded-full border border-[var(--landing-line)] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--landing-ink-faint)]">
                  {t("example.tag")}
                </span>
                <BriefcaseIcon size={16} className="text-[var(--landing-ink-faint)]" />
              </div>
              <p className="mt-5 font-outfit text-xl font-semibold text-[var(--landing-ink)]">
                {t("example.title")}
              </p>
              <p className="mt-1 text-sm text-[var(--landing-ink-soft)]">{t("example.meta")}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {["react", "typescript", "design"].map((key) => (
                  <span
                    key={key}
                    className="rounded-full border border-[var(--landing-line)] px-3 py-1 text-xs font-medium text-[var(--landing-ink-soft)]"
                  >
                    {t(`example.skills.${key}`)}
                  </span>
                ))}
              </div>
              <div className="mt-5 flex items-start gap-2 border-t border-[var(--landing-line)] pt-4 text-[13px] leading-5 text-[var(--landing-ink-soft)]">
                <CheckCircleIcon
                  size={16}
                  weight="fill"
                  className="mt-0.5 shrink-0 text-[var(--landing-accent)]"
                />
                {t("example.note")}
              </div>
            </div>
          </div>
        </section>

        <section className="public-section">
          <div className="public-container">
            <h2 className="public-section-title text-center">{t("offerTitle")}</h2>
            <p className="public-copy mx-auto mt-4 text-center">{t("offerIntro")}</p>
            <div className="mt-12 grid gap-4 md:grid-cols-3">
              {OFFER.map(({ key, icon: Icon }) => (
                <article
                  key={key}
                  className="rounded-[24px] border border-[var(--landing-line)] bg-[var(--landing-surface)] p-7"
                >
                  <span className="flex size-11 items-center justify-center rounded-full bg-[var(--landing-accent-soft)] text-[var(--landing-accent)]">
                    <Icon size={20} aria-hidden="true" />
                  </span>
                  <h3 className="mt-5 font-outfit text-xl font-semibold text-[var(--landing-ink)]">
                    {t(`offer.${key}.title`)}
                  </h3>
                  <p className="mt-2 text-[15px] leading-6 text-[var(--landing-ink-soft)]">
                    {t(`offer.${key}.body`)}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="public-section">
          <div className="public-container">
            <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
              <h2 className="public-section-title">{t("howTitle")}</h2>
              <p className="public-copy">{t("howIntro")}</p>
            </div>
            <ol className="mx-auto mt-10 grid max-w-4xl gap-4 md:grid-cols-3">
              {HOW.map((key, index) => (
                <li
                  key={key}
                  className="rounded-[24px] border border-[var(--landing-line)] bg-[var(--landing-surface)] p-6"
                >
                  <span className="flex size-8 items-center justify-center rounded-full bg-[var(--landing-ink)] font-outfit text-sm font-semibold tabular-nums text-[var(--landing-surface)]">
                    {index + 1}
                  </span>
                  <p className="mt-4 font-outfit text-base font-semibold text-[var(--landing-ink)]">
                    {t(`how.${key}.title`)}
                  </p>
                  <p className="mt-1 text-sm leading-6 text-[var(--landing-ink-soft)]">
                    {t(`how.${key}.body`)}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="landing-dark-band landing-section-tight px-5 sm:px-10 lg:px-16 xl:px-24">
          <div className="landing-container flex flex-col items-center gap-5 py-10 text-center">
            <h2 className="public-section-title">{t("ctaTitle")}</h2>
            <p className="max-w-xl text-base leading-relaxed text-[var(--landing-ink-inverse-soft)]">
              {t("ctaBody")}
            </p>
            <a
              href={mailto}
              className="inline-flex items-center gap-2 font-outfit text-sm font-semibold text-[var(--landing-ink)] underline underline-offset-4"
            >
              {t("ctaButton")}
              <ArrowRightIcon size={16} aria-hidden="true" className="rtl:-scale-x-100" />
            </a>
          </div>
        </section>
      </main>
      <Footer />
      <JsonLd
        data={webPageSchema({
          name: t("meta.title"),
          description: t("meta.description"),
          path: localeAlternates(locale, PATH).canonical,
        })}
      />
    </div>
  );
}
