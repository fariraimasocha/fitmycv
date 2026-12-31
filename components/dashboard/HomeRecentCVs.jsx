"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { EnvelopeSimpleIcon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import { HomeCard, HomeCardHeader } from "./HomeSplitCard";

const LINES = ["w-full", "w-11/12", "w-4/5", "w-2/5", "w-5/6"];

// The newest CVs as sheets on a shelf, cut off by the edge of the card like
// the CV at the top of the page. A second sheet behind means it has a letter.
export function HomeRecentCVs({ cvs, formatDay, delay }) {
  const t = useTranslations("dashboard.home");
  return (
    <HomeCard delay={delay}>
      <div className="p-5 sm:p-8 lg:px-10">
        <HomeCardHeader
          title={t("recent.title")}
          description={t("recent.description")}
          href="/dashboard/tailored"
          linkLabel={t("viewAll")}
        />
      </div>
      <ul className="grid grid-cols-2 gap-x-5 gap-y-6 border-t border-line bg-surface-2 px-5 pt-8 sm:gap-x-8 sm:px-8 lg:grid-cols-5 lg:px-10">
        {cvs.map((cv, index) => (
          <li key={cv._id} className={cn("h-44 overflow-hidden px-1 pt-2", index === 4 && "hidden lg:block")}>
            <Link
              href={`/dashboard/tailored/${cv._id}`}
              className="group relative block h-full rounded-plate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
            >
              {cv.hasCoverLetter && (
                <span
                  aria-hidden="true"
                  className="absolute inset-0 origin-top-right rotate-3 rounded-t-plate border border-line bg-white/60 dark:bg-white/20"
                />
              )}
              <span className="relative flex h-full flex-col rounded-t-plate border border-b-0 border-line bg-white p-3 transition-transform duration-200 ease-out motion-safe:group-hover:-translate-y-1 sm:p-4">
                <span dir="auto" className="line-clamp-2 shrink-0 text-sm leading-5 font-semibold break-words text-neutral-900 group-hover:underline">
                  {cv.jobTitle || t("untitledRole")}
                </span>
                <span dir="auto" className="mt-1 shrink-0 truncate text-xs text-neutral-600">
                  {cv.jobCompany || t("companyNotSet")}
                </span>
                <span className="mt-2 flex h-4 shrink-0 items-center justify-between gap-2 text-xs text-neutral-600 tabular-nums">
                  {formatDay(cv.createdAt)}
                  {cv.hasCoverLetter && (
                    <EnvelopeSimpleIcon size={14} className="shrink-0" role="img" aria-label={t("coverLetter")} />
                  )}
                </span>
                <span aria-hidden="true" className="mt-3 flex flex-col gap-2">
                  {LINES.map((width) => (
                    <span key={width} className={cn("h-1 shrink-0 rounded-full bg-neutral-200", width)} />
                  ))}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </HomeCard>
  );
}
