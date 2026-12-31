"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { KanbanIcon, LockSimpleIcon } from "@phosphor-icons/react";
import { HomeCardHeader, HomeSplitCard } from "./HomeSplitCard";
import { computeInsights } from "@/lib/applications";
import { cn } from "@/lib/utils";

// Empty row: a plain icon, one line, a quiet action below.
function EmptyNote({ icon: Icon, children, action }) {
  return (
    <div className="mt-6 flex flex-col gap-6 border-t border-line pt-6">
      <div className="flex items-start gap-3 text-ink-2">
        <Icon size={20} aria-hidden="true" className="mt-0.5 shrink-0" />
        <p className="text-sm leading-6">{children}</p>
      </div>
      {action}
    </div>
  );
}

export function DashboardPipelineCard({
  applications,
  isPremium,
  isLoading,
  aside,
  delay = 0,
}) {
  const t = useTranslations("dashboard");
  if (!isPremium) {
    return (
      <HomeSplitCard aside={aside} delay={delay}>
        <HomeCardHeader title={t("pipeline.title")} description={t("pipeline.proOnly")} />
        <EmptyNote
          icon={LockSimpleIcon}
          action={
            <Link href="/dashboard/upgrade" className="dashboard-secondary-btn self-start">
              {t("pipeline.seePlans")}
            </Link>
          }
        >
          {t("pipeline.upsell")}
        </EmptyNote>
      </HomeSplitCard>
    );
  }

  const rows = Array.isArray(applications) ? applications : [];
  const active = rows.filter((a) => !a.archived);
  const insights = computeInsights(active);
  const stages = insights.funnel;
  const fullest = Math.max(1, ...stages.map((s) => s.count));

  return (
    <HomeSplitCard aside={aside} delay={delay}>
      <HomeCardHeader
        title={t("pipeline.title")}
        description={
          insights.total > 0
            ? t("pipeline.inPipeline", { count: insights.total })
            : t("pipeline.nothingYet")
        }
        href="/dashboard/applications"
        linkLabel={t("pipeline.openBoard")}
      />

      {isLoading ? (
        <div className="mt-4 flex flex-1 flex-col gap-3">
          <div className="tool-skeleton h-2.5 rounded-full" />
          <div className="tool-skeleton h-4 w-2/3 rounded-sm" />
          <div className="tool-skeleton h-4 w-1/2 rounded-sm" />
        </div>
      ) : insights.total === 0 ? (
        <EmptyNote
          icon={KanbanIcon}
          action={
            <Link
              href="/dashboard/applications"
              className="dashboard-secondary-btn dashboard-secondary-btn-sm self-start"
            >
              {t("pipeline.openPipeline")}
            </Link>
          }
        >
          {t("pipeline.empty")}
        </EmptyNote>
      ) : (
        <>
          {/* Counts are where each application sits now. Bar heights are
              shares of the fullest stage, so the shape reads at a glance. */}
          <ul className="mt-8 mb-6 grid grid-cols-5 gap-2 sm:gap-4">
            {stages.map((s) => (
              <li key={s.key} className="flex min-w-0 flex-col">
                <span className="flex h-28 flex-col justify-end gap-2">
                  <span className="font-outfit text-2xl leading-none font-semibold tabular-nums text-ink-0">
                    {s.count}
                  </span>
                  <span
                    aria-hidden="true"
                    className={cn("min-h-1 rounded-plate", s.count > 0 ? "bg-dash-accent" : "bg-surface-3")}
                    style={{ height: `calc((100% - 2rem) * ${s.count / fullest})` }}
                  />
                </span>
                <span className="mt-2 text-app-caption leading-4 break-words hyphens-auto text-ink-2">
                  {t(`stages.${s.key}`)}
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-auto flex items-baseline justify-between border-t border-line pt-4">
            <span className="text-xs text-dash-muted">{t("pipeline.responseRate")}</span>
            <span className="font-outfit text-2xl font-semibold leading-none tabular-nums text-dash-ink">
              {insights.applied > 0 ? `${insights.responseRate}%` : t("pipeline.na")}
            </span>
          </div>
        </>
      )}
    </HomeSplitCard>
  );
}
