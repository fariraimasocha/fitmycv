"use client";

import { ENTER } from "@/lib/motion";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { motion, useReducedMotion } from "motion/react";
import { FileTextIcon, LinkIcon, UploadSimpleIcon, PenIcon } from "@phosphor-icons/react";
import { Input } from "@/components/ui/input";
import { trackEvent } from "@/lib/analytics";

// The home page's one main action. Tailoring needs a reference CV, so without
// one the card sends you to upload it instead of showing a form that would fail.
// It sits on the tinted surface, not a white card, so it reads as the start of
// the page rather than one more panel in the stack.
export function HomeJobLinkForm({ hasCV, delay = 0.05 }) {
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
      className="rounded-plate bg-surface-2 p-5 sm:p-8"
    >
      {hasCV ? (
        <>
          <h2 id="home-link-title" className="font-outfit">
            <span className="text-2xl font-semibold tracking-tight text-ink-0">
              {t("linkForm.title")}
            </span>
          </h2>
          <p className="mt-2 max-w-xl text-app-body leading-6 text-ink-2">
            {t("linkForm.description")}
          </p>
          <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <LinkIcon
                size={16}
                className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink-3"
                aria-hidden="true"
              />
              <Input
                type="url"
                required
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder={t("linkForm.placeholder")}
                aria-label={t("linkForm.label")}
                autoComplete="url"
                spellCheck={false}
                className="h-control w-full border-line bg-surface-1 ps-9 text-base sm:text-sm"
              />
            </div>
            <button type="submit" className="dashboard-primary-btn tap-target w-full sm:w-auto">
              <PenIcon size={16} aria-hidden="true" />
              {t("tailorMyCv")}
            </button>
          </form>
          <Link
            href="/dashboard/resume"
            className="tap-target mt-3 inline-flex items-center gap-1.5 text-app-caption font-medium text-ink-2 transition-colors hover:text-ink-0"
          >
            <FileTextIcon size={14} aria-hidden="true" />
            {t("myCv")}
          </Link>
        </>
      ) : (
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 id="home-link-title" className="font-outfit">
              <span className="text-2xl font-semibold tracking-tight text-ink-0">
                {t("linkForm.noCvTitle")}
              </span>
            </h2>
            <p className="mt-2 max-w-xl text-app-body leading-6 text-ink-2">
              {t("linkForm.noCvDescription")}
            </p>
          </div>
          <Link href="/dashboard/resume" className="dashboard-primary-btn tap-target w-full shrink-0 sm:w-auto">
            <UploadSimpleIcon size={16} aria-hidden="true" />
            {t("linkForm.noCvAction")}
          </Link>
        </div>
      )}
    </motion.section>
  );
}
