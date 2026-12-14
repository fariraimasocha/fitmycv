import { withDualmark } from "@dualmark/nextjs";
import createNextIntlPlugin from "next-intl/plugin";
import { SITE_URL } from "./lib/site.js";

const withNextIntl = createNextIntlPlugin("./i18n/request.js");

/** @type {import('next').NextConfig} */
const nextConfig = {
  trailingSlash: false,
  images: {
    formats: ["image/avif", "image/webp"],
  },
  experimental: {
    // Three root layouts (app/[locale], app/(site), app/(app)) leave no single
    // layout for unmatched URLs, so app/global-not-found.js renders those.
    globalNotFound: true,
    optimizePackageImports: [
      "@phosphor-icons/react",
      "radix-ui",
      "motion",
    ],
  },
  async redirects() {
    return [
      {
        source: "/",
        has: [{ type: "host", value: "^fitmycv\\.link$" }],
        destination: "https://www.fitmycv.link/",
        permanent: true,
      },
      {
        source: "/:path+",
        has: [{ type: "host", value: "^fitmycv\\.link$" }],
        destination: "https://www.fitmycv.link/:path+",
        permanent: true,
      },
      // Tailoring posts merged into one guide (Nov 2026).
      ...[
        "tips-for-tailoring-a-cv-to-specific-jobs",
        "how-to-tailor-resume-for-free",
        "tailor-cv-from-master-resume",
        "how-to-tailor-a-resume-for-a-specific-job",
      ].map((slug) => ({
        source: `/blog/${slug}`,
        destination: "/blog/tired-of-tailoring-resume-for-every-job",
        permanent: true,
      })),
      // Zero-click posts removed, Nov 26 2026. Each goes to its closest live page.
      ...[
        ["career-change-cv", "/tailor-cv-from-job-link"],
        ["how-to-follow-up-on-a-job-application", "/blog/how-to-email-a-job-application"],
        ["cover-letter-with-no-experience", "/ai-cover-letter-generator"],
        ["skills-to-put-on-a-resume", "/resume-skills-generator"],
      ].map(([slug, destination]) => ({ source: `/blog/${slug}`, destination, permanent: true })),
      // Same query as /jobscan-alternative, merged into it Dec 14 2026.
      { source: "/blog/jobscan-alternative", destination: "/jobscan-alternative", permanent: true },
    ];
  },
  async rewrites() {
    return [{ source: "/llms.txt", destination: "/llm.txt" }];
  },
  async headers() {
    return [
      {
        // AEO Spec md.vary: markdown twins must advertise that the
        // representation depends on Accept. Next overwrites Vary on
        // prerendered RSC responses, so this is a second layer for .md URLs.
        source: "/index.md",
        headers: [{ key: "Vary", value: "Accept" }],
      },
      {
        source: "/:path*.md",
        headers: [{ key: "Vary", value: "Accept" }],
      },
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval' https: https://datafa.st https://app.chatwoot.com",
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data: blob: https:",
              "font-src 'self' data:",
              "connect-src 'self' https: wss: https://datafa.st",
              "frame-src https://app.chatwoot.com",
              "worker-src 'self' blob:",
              "frame-ancestors 'none'",
            ].join("; "),
          },
          { key: "X-DNS-Prefetch-Control", value: "on" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
        ],
      },
    ];
  },
};

export default withDualmark(withNextIntl(nextConfig), {
  siteUrl: SITE_URL,
});
