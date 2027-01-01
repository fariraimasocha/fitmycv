import { SITE_URL } from "@/lib/site";
import { INDEXED_POSTS } from "@/content/blog";
import { MARKETING_PAGES } from "@/content/pages";
import { RESUME_EXAMPLES } from "@/content/resume-examples";
import { ATS_COMPANIES } from "@/content/ats-companies";
import { NOINDEX_PATHS, TRANSLATED_PATHS, localeAlternates } from "@/lib/seo";
import { routing } from "@/i18n/routing";

function languageUrls(path) {
  const { languages } = localeAlternates("en", path);
  return Object.fromEntries(
    Object.entries(languages).map(([lang, href]) => [lang, `${SITE_URL}${href}`])
  );
}

export default function sitemap() {
  // ponytail: one date for every non-blog page. Bump it when those pages really change,
  // or give pages their own dates if they start changing independently.
  const lastModified = new Date("2026-11-01");

  const staticRoutes = [
    { path: "", changeFrequency: "weekly", priority: 1 },
    {
      path: "/tailor-cv-from-job-link",
      changeFrequency: "weekly",
      priority: 0.9,
    },
    { path: "/how-it-works", changeFrequency: "monthly", priority: 0.8 },
    { path: "/job-tracker", changeFrequency: "monthly", priority: 0.9 },
    { path: "/jobs", changeFrequency: "daily", priority: 0.9 },
    { path: "/remote-job-boards", changeFrequency: "monthly", priority: 0.8 },
    { path: "/remote-companies", changeFrequency: "monthly", priority: 0.8 },
    { path: "/blog", changeFrequency: "weekly", priority: 0.8 },
    { path: "/resume-examples", changeFrequency: "monthly", priority: 0.8 },
    { path: "/ats", changeFrequency: "monthly", priority: 0.9 },
    { path: "/ats-market-share", changeFrequency: "monthly", priority: 0.8 },
    { path: "/about/farirai-masocha", changeFrequency: "monthly", priority: 0.5 },
    { path: "/cv-examples", changeFrequency: "monthly", priority: 0.7 },
    { path: "/pricing", changeFrequency: "monthly", priority: 0.8 },
    { path: "/for-employers", changeFrequency: "monthly", priority: 0.6 },
    { path: "/support", changeFrequency: "monthly", priority: 0.5 },
    { path: "/privacy-policy", changeFrequency: "yearly", priority: 0.3 },
    { path: "/terms-and-conditions", changeFrequency: "yearly", priority: 0.3 },
  ];

  // Landing pages carrying a primary keyword rank above the informational ones.
  const highIntent = new Set([
    "resume-job-match-checker",
    "save-job-posting-as-pdf",
    "cv-format-checker",
    "resume-weak-words-checker",
    "employment-gap-explanation-generator",
    "missing-resume-keywords",
    "resume-bullet-rewriter",
    "resume-headline-generator",
    "professional-summary-generator",
    "job-description-to-resume-bullets",
    "linkedin-url-for-resume",
    "linkedin-profile-checker",
    "resume-keywords",
    "ats-resume-checker",
    "cv-checker",
    "job-application-letter-generator",
    "resume-keywords-generator",
    "ai-cover-letter-generator",
    "cover-letter-builder",
    "resume-optimizer",
    "huntr-alternative",
    "enhancv-alternative",
    "rezi-alternative",
    "resume-worded-alternative",
    "tailoredcv-alternative",
    "seekario-alternative",
    "visualcv-alternative",
    "fastapply-alternative",
    "compare",
  ]);

  const marketingRoutes = MARKETING_PAGES.map(({ slug }) => ({
    path: `/${slug}`,
    changeFrequency: "monthly",
    priority: highIntent.has(slug) ? 0.9 : 0.7,
  }));

  const exampleRoutes = RESUME_EXAMPLES.map(({ slug }) => ({
    path: `/resume-examples/${slug}`,
    changeFrequency: "monthly",
    priority: 0.6,
  }));

  const atsRoutes = ATS_COMPANIES.map(({ slug }) => ({
    path: `/ats/${slug}`,
    changeFrequency: "monthly",
    priority: 0.6,
  }));

  const routes = [...staticRoutes, ...marketingRoutes, ...exampleRoutes, ...atsRoutes].map(
    ({ path, changeFrequency, priority }) => ({
      url: `${SITE_URL}${path}`,
      lastModified,
      changeFrequency,
      priority,
      ...(TRANSLATED_PATHS.includes(path)
        ? { alternates: { languages: languageUrls(path) } }
        : {}),
    })
  );

  // Each translated page also gets its own entry per language.
  const localizedRoutes = routing.locales.filter((l) => l !== routing.defaultLocale).flatMap((locale) =>
    [...staticRoutes, ...marketingRoutes]
      .filter(({ path }) => TRANSLATED_PATHS.includes(path))
      .map(({ path, changeFrequency, priority }) => ({
        url: `${SITE_URL}${localeAlternates(locale, path).canonical}`,
        lastModified,
        changeFrequency,
        priority,
        alternates: { languages: languageUrls(path) },
      }))
  );

  // Posts carry their own lastModified so a content refresh is a real signal.
  const postRoutes = INDEXED_POSTS.map(({ meta }) => ({
    url: `${SITE_URL}/blog/${meta.slug}`,
    lastModified: new Date(meta.updated || meta.date),
    changeFrequency: "monthly",
    priority: 0.7,
  }));

  return [...routes, ...localizedRoutes, ...postRoutes].filter(
    ({ url }) => !NOINDEX_PATHS.has(url.slice(SITE_URL.length))
  );
}
