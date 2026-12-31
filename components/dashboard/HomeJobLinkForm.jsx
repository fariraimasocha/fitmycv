"use client";

import { ENTER } from "@/lib/motion";
import { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { motion, useReducedMotion } from "motion/react";
import { FileTextIcon, LinkIcon, UploadSimpleIcon, PenIcon } from "@phosphor-icons/react";
import { ScaledDocument } from "@/components/cv/ScaledDocument";
import { SPLIT_GRID } from "./HomeSplitCard";
import { trackEvent } from "@/lib/analytics";

const LINES = ["w-1/2", "w-1/3", "w-full", "w-11/12", "w-4/5", "w-2/5", "w-10/12", "w-9/12"];

/** Stands in for the CV: while it loads, and for people who have not added one. */
function BlankLines() {
  return (
    <div className="flex flex-col gap-3 p-6">
      {LINES.map((width) => (
        <span key={width} className={`h-1.5 rounded-full bg-neutral-200 ${width}`} />
      ))}
    </div>
  );
}

// The templates are a large file and the page works without them, so they load
// after the form does.
const ResumeTemplate = dynamic(
  () => import("@/components/ResumePreview").then((module) => module.ResumeTemplate),
  { ssr: false, loading: BlankLines },
);

/** The user's own CV as a sheet of paper, cut off by the edge of the card. */
function CvSheet({ cv, label }) {
  return (
    <div className="group relative hidden overflow-hidden border-s border-line bg-surface-2 lg:block">
      <div
        dir="ltr"
        inert
        className="absolute inset-x-10 top-8 h-full transition-transform duration-200 ease-out motion-safe:group-hover:-translate-y-1"
      >
        <div className="absolute inset-0 origin-top-right rotate-3 rounded-plate border border-line bg-white/60 dark:bg-white/20" />
        <div className="relative h-full overflow-hidden rounded-plate border border-line bg-white">
          {cv ? (
            <ScaledDocument>
              <ResumeTemplate
                data={{
                  basics: cv.basics ?? {},
                  work: cv.work ?? [],
                  education: cv.education ?? [],
                  certifications: cv.certifications ?? [],
                  references: cv.references ?? [],
                  skills: cv.skills ?? [],
                }}
                template={cv.template}
                style={cv.templateStyle}
              />
            </ScaledDocument>
          ) : (
            <BlankLines />
          )}
        </div>
      </div>
      {/* Beside the sheet, not around it: a CV has links of its own. */}
      {label && (
        <Link
          href="/dashboard/resume"
          className="absolute inset-0 flex items-end justify-end p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40"
        >
          <span className="inline-flex h-8 items-center gap-1.5 rounded-control border border-line bg-surface-1 px-3 text-app-caption font-medium text-ink-1 transition-colors group-hover:text-ink-0">
            <FileTextIcon size={14} aria-hidden="true" />
            {label}
          </span>
        </Link>
      )}
    </div>
  );
}

// The home page's one main action. Tailoring needs a reference CV, so without
// one the card sends you to upload it instead of showing a form that would fail.
export function HomeJobLinkForm({ hasCV, cv, delay = 0.05 }) {
  const t = useTranslations("dashboard.home");
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const [url, setUrl] = useState("");

  const handleSubmit = (event) => {
    event.preventDefault();
    const link = url.trim();
    if (!link) return;
    trackEvent("home_link_submitted");
    router.push(`/dashboard/tailor?url=${encodeURIComponent(link)}&auto=1`);
  };

  return (
    <motion.section
      initial={reduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...ENTER, delay }}
      aria-labelledby="home-link-title"
      className={`dashboard-card grid overflow-hidden rounded-plate lg:min-h-64 ${SPLIT_GRID}`}
    >
      <div className="flex min-w-0 flex-col justify-center p-5 sm:p-8 lg:p-10">
        <h2 id="home-link-title" className="font-outfit">
          <span className="text-2xl font-semibold tracking-[-0.01em] text-balance text-ink-0">
            {t(hasCV ? "linkForm.title" : "linkForm.noCvTitle")}
          </span>
        </h2>
        <p className="mt-2 max-w-2xl text-app-body leading-6 text-pretty text-ink-2">
          {t(hasCV ? "linkForm.description" : "linkForm.noCvDescription")}
        </p>

        {hasCV ? (
          <>
            {/* One bar: the link and the button that uses it. */}
            <form
              onSubmit={handleSubmit}
              className="mt-6 flex flex-col gap-2 sm:flex-row sm:gap-0 sm:rounded-lg sm:border sm:border-ink-3/60 sm:bg-surface-0 sm:p-1.5 sm:transition-shadow sm:focus-within:border-dash-accent sm:focus-within:ring-3 sm:focus-within:ring-dash-accent/15"
            >
              <label className="flex h-12 min-w-0 cursor-text items-center gap-3 rounded-control border border-ink-3/60 bg-surface-0 px-3 focus-within:border-dash-accent sm:h-11 sm:flex-1 sm:border-0 sm:bg-transparent">
                <LinkIcon size={18} className="shrink-0 text-ink-2" aria-hidden="true" />
                <input
                  type="url"
                  required
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder={t("linkForm.placeholder")}
                  aria-label={t("linkForm.label")}
                  autoComplete="url"
                  spellCheck={false}
                  className="h-full w-full min-w-0 bg-transparent text-base text-ink-0 outline-none placeholder:text-ink-2"
                />
              </label>
              <button type="submit" className="dashboard-primary-btn h-12 w-full shrink-0 sm:h-11 sm:w-auto">
                <PenIcon size={16} aria-hidden="true" />
                {t("tailorMyCv")}
              </button>
            </form>
            {/* The sheet links to the CV on wide screens. */}
            <Link
              href="/dashboard/resume"
              className="tap-target mt-4 inline-flex items-center gap-1.5 self-start text-app-caption font-medium text-ink-2 transition-colors hover:text-ink-0 lg:hidden"
            >
              <FileTextIcon size={14} aria-hidden="true" />
              {t("myCv")}
            </Link>
          </>
        ) : (
          <Link href="/dashboard/resume" className="dashboard-primary-btn mt-6 h-12 w-full self-start sm:h-11 sm:w-auto">
            <UploadSimpleIcon size={16} aria-hidden="true" />
            {t("linkForm.noCvAction")}
          </Link>
        )}
      </div>

      <CvSheet cv={cv} label={hasCV ? t("myCv") : null} />
    </motion.section>
  );
}
