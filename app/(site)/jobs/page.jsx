import { setRequestLocale } from "next-intl/server";
import Link from "next/link";
import Header from "@/components/Header";
import Footer from "@/components/landing/Footer";
import CTABand from "@/components/landing/CTABand";
import JobsBrowser from "./JobsBrowser";

export const metadata = {
  title: "Remote Jobs From Company Career Pages",
  description:
    "Remote jobs pulled from company career pages twice a day, posted by the employer, not an aggregator. Find a role, then tailor your CV to it in one click.",
  keywords: [
    "remote jobs",
    "remote job board",
    "company career pages",
    "greenhouse remote jobs",
    "lever remote jobs",
    "remote software engineer jobs",
  ],
  alternates: {
    canonical: "/jobs",
  },
  openGraph: {
    type: "website",
    url: "/jobs",
    siteName: "FitMyCV",
    title: "Remote Jobs From Company Career Pages | FitMyCV",
    description:
      "Fresh remote jobs pulled straight from company career pages twice a day. Find a role, then tailor your CV to it in one click.",
    images: [
      {
        url: "/hero-new.png",
        width: 3024,
        height: 1724,
        alt: "Remote jobs from company career pages",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Remote Jobs From Company Career Pages | FitMyCV",
    description:
      "Fresh remote jobs pulled straight from company career pages twice a day.",
    images: ["/hero-new.png"],
  },
};

export default function JobsPage() {
  setRequestLocale("en");
  return (
    <div className="landing-root min-h-screen">
      <Header />
      <main dir="ltr">
        <section className="relative isolate overflow-hidden px-5 pb-10 pt-32 sm:px-10 lg:px-16 xl:px-24">
          <div className="landing-container flex flex-col items-center text-center">
            <div className="landing-eyebrow">
              <div className="h-2 w-2 shrink-0 rounded-full bg-[var(--landing-primary)]" />
              Find Jobs
            </div>
            <h1
              className="font-serif-display mt-6 max-w-4xl font-normal leading-[1.02] tracking-normal text-[var(--landing-ink)]"
              style={{ fontSize: "clamp(36px, 5.4vw, 68px)" }}
            >
              Remote jobs, straight from the source.
            </h1>
            <p className="mt-5 max-w-2xl text-lg font-semibold leading-8 text-[var(--landing-ink-soft)] sm:text-xl">
              New roles twice a day, pulled straight from company career pages.
            </p>
          </div>
        </section>

        <section className="px-5 sm:px-10 lg:px-16 xl:px-24">
          <JobsBrowser startRemote />
        </section>

        <section className="landing-section-tight px-5 sm:px-10 lg:px-16 xl:px-24">
          <div className="landing-container">
            <h2 className="landing-section-title text-center text-2xl sm:text-3xl">More places to look</h2>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <Link href="/remote-job-boards" className="landing-card landing-lift group flex flex-col gap-2 rounded-2xl p-6">
                <span className="font-outfit text-base font-extrabold text-[var(--landing-ink)]">Remote job boards</span>
                <span className="text-sm leading-6 text-[var(--landing-ink-soft)]">A checked directory of boards, from general to regional, niche and aggregators.</span>
              </Link>
              <Link href="/remote-companies" className="landing-card landing-lift group flex flex-col gap-2 rounded-2xl p-6">
                <span className="font-outfit text-base font-extrabold text-[var(--landing-ink)]">Remote companies</span>
                <span className="text-sm leading-6 text-[var(--landing-ink-soft)]">Over 200 companies with remote teams, each with its careers link.</span>
              </Link>
            </div>
          </div>
        </section>

        <CTABand />
      </main>
      <Footer />
    </div>
  );
}
