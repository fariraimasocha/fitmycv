import { getTranslations, setRequestLocale } from "next-intl/server";
import {
  ArrowRightIcon,
  EnvelopeSimpleIcon,
  GoogleLogoIcon,
  MapPinIcon,
  PenIcon,
  UploadSimpleIcon,
} from "@phosphor-icons/react/dist/ssr";
import Header from "@/components/Header";
import Footer from "@/components/landing/Footer";
import AuthLink from "@/components/landing/AuthLink";
import AutopilotSection from "@/components/landing/AutopilotSection";
import CTABand from "@/components/landing/CTABand";
import { ProductImage } from "@/components/landing/ProductPreview";
import FaqSection from "@/components/content/FaqSection";
import JsonLd from "@/components/JsonLd";
import { faqSchema, howToSchema, localeAlternates, pageMetadata } from "@/lib/seo";
import { getServerPricing } from "@/lib/server-pricing";
import { Link } from "@/i18n/navigation";

const PATH = "/how-it-works";

// Order matters: this is the order a new user does things in. `image` is a real
// screen; steps without one draw a small preview from the app's own labels.
const STEPS = [
  { key: "account", href: "/auth" },
  { key: "upload" },
  { key: "find", href: "/jobs" },
  { key: "tailor", image: "/landing/job-link.png", href: "/tailor-cv-from-job-link" },
  { key: "download", image: "/landing/tailored-cv.png", href: "/pricing" },
  { key: "apply", image: "/landing/applications.png", href: "/job-tracker" },
];

const FAQ_KEYS = ["free", "ownJob", "submit", "invent"];

// Sample roles, tagged "Example" in the preview.
const SAMPLE_JOBS = ["Senior Frontend Engineer", "Product Designer", "Data Analyst"];

export async function generateMetadata({ params }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "pages.howItWorks" });
  const alternates = localeAlternates(locale, PATH);
  return {
    ...pageMetadata({ title: t("metaTitle"), description: t("metaDescription"), path: alternates.canonical }),
    alternates,
  };
}

async function StepPreview({ step, locale }) {
  const auth = await getTranslations({ locale, namespace: "auth" });
  const upload = await getTranslations({ locale, namespace: "tailor.upload" });
  const landing = await getTranslations({ locale, namespace: "landing" });

  if (step === "account") return <div className="how-preview">
    <p className="how-preview-title">{auth("title")}</p>
    <span className="how-preview-btn how-preview-btn-quiet"><GoogleLogoIcon size={18} weight="bold" />{auth("google")}</span>
    <span className="how-preview-note">{auth("or")}</span>
    <span className="how-preview-field">{auth("emailPlaceholder")}</span>
    <span className="how-preview-btn"><EnvelopeSimpleIcon size={18} />{auth("sendLink")}</span>
  </div>;

  if (step === "upload") return <div className="how-preview">
    <div className="how-preview-drop">
      <span className="how-preview-icon"><UploadSimpleIcon size={26} /></span>
      <span>{upload("dropHere")}</span>
      <span className="how-preview-note">{upload("hint")}</span>
    </div>
    <span className="how-preview-btn"><UploadSimpleIcon size={18} />{upload("submit")}</span>
  </div>;

  return <div className="how-preview">
    <span className="bento-sample-tag">{landing("suite.free.example")}</span>
    {SAMPLE_JOBS.map((title) => <div key={title} className="how-preview-job">
      <span className="min-w-0"><strong>{title}</strong><span className="how-preview-note"><MapPinIcon size={14} />Remote</span></span>
      <span className="how-preview-btn how-preview-btn-quiet"><PenIcon size={16} />{landing("redesign.start")}</span>
    </div>)}
  </div>;
}

export default async function HowItWorksPage({ params }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [t, { pricing }] = await Promise.all([
    getTranslations({ locale, namespace: "pages.howItWorks" }),
    getServerPricing(),
  ]);
  const faqs = FAQ_KEYS.map((key) => ({ q: t(`faqs.${key}.q`), a: t(`faqs.${key}.a`) }));

  return <div className="landing-root public-redesign min-h-screen">
    <Header />
    <main id="main-content">
      <section className="public-section public-product-hero"><div className="public-container">
        <p className="public-eyebrow">{t("eyebrow")}</p>
        <h1 className="public-product-title">{t("title")}</h1>
        <p className="public-copy">{t("intro")}</p>
        <AuthLink href="/auth" className="landing-primary-btn feature-cta">{t("cta")}<ArrowRightIcon size={18} aria-hidden="true" className="rtl:-scale-x-100" /></AuthLink>
        <ol className="how-index">
          {STEPS.map(({ key }, index) => <li key={key}><a href={`#${key}`}>
            <span className="steps-tab-number" aria-hidden="true">{index + 1}</span>{t(`steps.${key}.title`)}
          </a></li>)}
        </ol>
      </div></section>

      <section className="public-section"><ol className="public-container public-stories">
        {STEPS.map(({ key, image, href }, index) => <li key={key} id={key} className={`public-story scroll-mt-24 ${index % 2 ? "public-story-reverse" : ""}`}>
          <div className="public-story-copy">
            <p className="public-eyebrow">{t("stepLabel", { number: index + 1 })}</p>
            <h2 className="public-section-title">{t(`steps.${key}.title`)}</h2>
            <p className="public-copy">{t(`steps.${key}.body`)}</p>
            <p className="public-access-note">{t(`steps.${key}.note`)}</p>
            {href && <StepLink href={href}>{t(`steps.${key}.link`)}<ArrowRightIcon size={18} aria-hidden="true" className="rtl:-scale-x-100" /></StepLink>}
          </div>
          {image
            ? <ProductImage image={image} alt={t(`steps.${key}.alt`)} />
            : <div className="product-preview-frame" role="img" aria-label={t(`steps.${key}.alt`)}><div aria-hidden="true"><StepPreview step={key} locale={locale} /></div></div>}
        </li>)}
      </ol></section>

      <AutopilotSection />
      <FaqSection faqs={faqs} heading={t("faqHeading")} />
      <CTABand lifetimePrice={pricing.lifetime.price} />
    </main>
    <Footer />
    <JsonLd data={faqSchema(faqs)} />
    <JsonLd data={howToSchema({
      name: t("title"),
      description: t("metaDescription"),
      steps: STEPS.map(({ key }) => ({ name: t(`steps.${key}.title`), text: t(`steps.${key}.body`) })),
    })} />
  </div>;
}

// Sign in goes through AuthLink, which handles in-app browsers Google blocks.
function StepLink({ href, children }) {
  const Component = href === "/auth" ? AuthLink : Link;
  return <Component href={href} className="public-text-link">{children}</Component>;
}
