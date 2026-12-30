"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { GradeBadge } from "@/components/GradeBadge";
import { DashboardPanelHeader } from "@/components/dashboard";
import { LockSimpleIcon } from "@phosphor-icons/react";
import { trackEvent } from "@/lib/analytics";
import { AnimatedNumber } from "@/components/charts/AnimatedNumber";
import { ArcGauge } from "@/components/charts/ArcGauge";
import { DEGREE_CAP } from "@/lib/fit-score";

const globalScoreColor = (score) => {
  if (score >= 4) return "var(--landing-success)";
  if (score >= 3) return "var(--landing-ink)";
  if (score >= 2) return "var(--landing-ink-soft)";
  return "var(--landing-accent)";
};

// Returns a message key under tailor.jobMatch.levels.
const globalScoreLabel = (score) => {
  if (score >= 4.5) return "excellent";
  if (score >= 4) return "strong";
  if (score >= 3) return "good";
  if (score >= 2) return "fair";
  return "weak";
};

const STATUSES = ["met", "partial", "missing"];

function LoadingSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true">
      <div className="flex items-center gap-4">
        <div className="tool-skeleton h-20 w-20 shrink-0 rounded-full" />
        <div className="flex-1 space-y-2">
          <div className="tool-skeleton h-4 w-2/3 rounded-sm" />
          <div className="tool-skeleton h-3 w-full rounded-sm" />
          <div className="tool-skeleton h-3 w-4/5 rounded-sm" />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="tool-skeleton h-8 w-full rounded-md" />
        ))}
      </div>
    </div>
  );
}

// Same frame as the other result cards: header row over a hairline, then body.
function CardFrame({ title, description, action, children }) {
  return (
    <section className="dashboard-card flex flex-col overflow-hidden rounded-lg">
      <div className="dashboard-card-pad border-b border-[var(--landing-line)]">
        <DashboardPanelHeader title={title} description={description} action={action} />
      </div>
      <div className="dashboard-card-pad">{children}</div>
    </section>
  );
}

export default function JobMatchScoreCard({ scoreData, isLoading, locked = false }) {
  const t = useTranslations("tailor.jobMatch");
  const tStatus = useTranslations("tailor.jobRequirements.status");

  if (locked) {
    return (
      <CardFrame title={t("title")} description={t("locked.description")}>
        <div className="flex flex-col gap-4 rounded-md border border-dashed border-[var(--landing-line)] bg-[var(--landing-paper-soft)] p-4">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[var(--landing-surface)] text-[var(--landing-ink-soft)] landing-inset-edge">
              <LockSimpleIcon size={17} aria-hidden="true" />
            </span>
            <p className="text-sm leading-6 text-[var(--landing-ink-soft)]">{t("locked.upsell")}</p>
          </div>
          <Link
            href="/dashboard/upgrade"
            onClick={() => trackEvent("upgrade_clicked", { source: "job_match_card" })}
            className="dashboard-primary-btn w-full text-sm"
          >
            {t("locked.seePlans")}
          </Link>
        </div>
      </CardFrame>
    );
  }

  if (isLoading) {
    return (
      <CardFrame title={t("title")} description={t("scoring")}>
        <LoadingSkeleton />
      </CardFrame>
    );
  }

  if (!scoreData) return null;

  const { globalScore, globalGrade, counts = {}, cap, checks = [], pay } = scoreData;
  const color = globalScoreColor(globalScore);
  const label = t(`levels.${globalScoreLabel(globalScore)}`);

  return (
    <CardFrame
      title={t("title")}
      description={t("description")}
      action={<GradeBadge grade={globalGrade} className="shrink-0" />}
    >
      <div className="space-y-4">
        <div className="flex items-center gap-4">
          <ArcGauge
            value={globalScore}
            max={5}
            size={80}
            strokeWidth={6}
            color={color}
            label={t("gaugeLabel", { score: globalScore })}
          >
            <AnimatedNumber
              value={globalScore}
              decimals={1}
              className="text-center font-outfit text-2xl font-semibold leading-none tabular-nums tracking-[-0.02em] text-foreground"
            />
            <span className="text-xs text-muted-foreground">/5</span>
          </ArcGauge>
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-sm font-semibold" style={{ color }}>
              {label}
            </p>
            <p className="text-sm leading-6 text-[var(--landing-ink-soft)]">{t("how")}</p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {STATUSES.map((status) => (
            <div
              key={status}
              className="rounded-md border border-[var(--landing-line)] bg-[var(--landing-paper-soft)] px-3 py-2"
            >
              <p className="font-outfit text-lg font-semibold leading-none tabular-nums text-foreground">
                {counts[status] ?? 0}
              </p>
              <p className="mt-1 text-xs leading-4 text-muted-foreground">{tStatus(status)}</p>
            </div>
          ))}
        </div>

        {cap && (
          <div className="rounded-md border border-[var(--landing-line)] bg-[var(--landing-paper-soft)] p-3">
            <p className="text-sm font-medium leading-6 text-foreground">{t("cap", { cap: DEGREE_CAP })}</p>
            <p className="mt-1 text-sm leading-6 text-[var(--landing-ink-soft)]">{cap.line}</p>
          </div>
        )}

        {checks.length > 0 && (
          <div className="space-y-2 border-t border-[var(--landing-line)] pt-4">
            <p className="text-sm font-semibold text-foreground">{t("checksTitle")}</p>
            <p className="text-sm leading-6 text-[var(--landing-ink-soft)]">{t("checksNote")}</p>
            <ul className="list-disc space-y-1 ps-5 text-sm leading-6 text-[var(--landing-ink-soft)]">
              {checks.map((check, i) => (
                <li key={i}>{check.line}</li>
              ))}
            </ul>
          </div>
        )}

        <p className="border-t border-[var(--landing-line)] pt-4 text-xs leading-5 text-muted-foreground">
          {pay ? t("pay", { pay }) : t("noPay")}
        </p>
      </div>
    </CardFrame>
  );
}
