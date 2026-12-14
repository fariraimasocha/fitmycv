// Site-wide metadata, shared by the three root layouts: app/[locale],
// app/(site) and app/(app). Each one re-exports it.
import { SITE_URL } from "@/lib/site";

export const rootMetadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Tailor Your CV From a Job Link in Seconds | FitMyCV",
    template: "%s | FitMyCV",
  },
  description:
    "Tailor your CV and cover letter to any job description in seconds. AI-powered keyword matching, ATS optimization, and one-click PDF export.",
  // "tailor cv to job description" deliberately lives on
  // /tailor-cv-from-job-link, not here. Two pages chasing one head term split
  // the signal and neither wins it.
  keywords: [
    "tailor cv from job link",
    "tailor resume from job url",
    "paste job link to tailor resume",
    "tailored cv from job posting url",
    "ai resume from job link",
    "ai cv tailoring",
    "ats optimization",
    "ai cover letter from job link",
    "tailored resume",
    "resume tailoring",
  ],
  authors: [{ name: "FitMyCV" }],
  creator: "FitMyCV",
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "/",
    siteName: "FitMyCV",
    title: "Tailor Your CV From a Job Link in Seconds | FitMyCV",
    description:
      "Tailor your CV and cover letter to any job description in seconds. AI-powered keyword matching, ATS optimization, and one-click PDF export.",
    images: [
      {
        url: "/social-preview.jpg?v=2",
        width: 1200,
        height: 630,
        alt: "FitMyCV: Land more interviews with a CV that fits",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Tailor Your CV From a Job Link in Seconds | FitMyCV",
    description:
      "Tailor your CV and cover letter to any job description in seconds. AI-powered keyword matching, ATS optimization, and one-click PDF export.",
    images: [
      {
        url: "/social-preview.jpg?v=2",
        width: 1200,
        height: 630,
        alt: "FitMyCV: Land more interviews with a CV that fits",
      },
    ],
  },
  robots: {
    index: true,
    follow: true,
  },
  manifest: "/favicon/site.webmanifest",
  other: {
    "theme-color": "#1f1f1f",
  },
};
