"use client";

import { ClockIcon, FileTextIcon, MapPinIcon, PaperPlaneTiltIcon } from "@phosphor-icons/react";
import { useTranslations } from "next-intl";
import { ApplicationActionsMenu } from "@/components/applications/ApplicationActionsMenu";
import { STAGE_WAIT_DAYS, daysInStage, goneQuiet, initials } from "@/lib/applications";
import { cn } from "@/lib/utils";

// Ported from Reactive Resume's application-card.tsx. Styled as a flat
// hairline card so it matches the rest of the dashboard.
// `now` comes from the board so render stays pure. Without it the card shows
// no day count.
export function ApplicationCard({ application, onClick, onEdit, dragging, now }) {
  const t = useTranslations("dashboard.appComponents.card");
  const live = now && !application.archived && STAGE_WAIT_DAYS[application.status];
  const days = live ? daysInStage(application, now) : null;
  const quiet = live ? goneQuiet(application, now) : false;
  // A date the user picked can fall before the stage's own wait runs out.
  const followUp =
    !quiet &&
    !application.archived &&
    application.followUpDate &&
    now &&
    new Date(application.followUpDate).getTime() <= now;
  // Autopilot prepared it but nothing was sent: the detail sheet has the pack.
  const readyToApply =
    application.status === "evaluated" && (application.tags ?? []).includes("autopilot");

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onClick?.();
        }
      }}
      className={cn(
        "dashboard-card group relative w-full cursor-pointer rounded-plate p-3 text-start outline-none transition-colors hover:border-[var(--dash-muted)] focus-visible:ring-2 focus-visible:ring-ring/40",
        dragging && "opacity-60"
      )}
    >
      {onEdit && (
        <ApplicationActionsMenu
          application={application}
          onEdit={onEdit}
          showOnHover
          className="absolute top-2 end-2"
        />
      )}
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-2 font-outfit text-xs font-semibold text-foreground">
          {initials(application.jobCompany)}
        </span>
        <div className={cn("min-w-0 flex-1", onEdit && "pe-6")}>
          <p className="truncate text-sm font-semibold text-foreground">{application.jobTitle}</p>
          <p className="truncate text-xs text-muted-foreground">{application.jobCompany}</p>
        </div>
        {followUp && (
          <span
            title={t("needsFollowUp")}
            aria-label={t("needsFollowUp")}
            className={cn(
              "mt-2 h-2 w-2 shrink-0 rounded-full bg-[var(--landing-accent)] ring-2 ring-[var(--landing-accent-soft)]",
              onEdit && "me-6"
            )}
          />
        )}
      </div>
      {(application.location || application.salary) && (
        <div className="mt-3 flex items-center gap-x-2 text-xs text-muted-foreground">
          {application.location && (
            <span className="inline-flex min-w-0 items-center gap-1">
              <MapPinIcon size={12} className="shrink-0" aria-hidden="true" />
              <span className="truncate">{application.location}</span>
            </span>
          )}
          {application.salary && (
            <span className="ms-auto shrink-0 font-medium tabular-nums text-foreground">
              {application.salary}
            </span>
          )}
        </div>
      )}
      {(application.tailoredCVId || application.source || readyToApply || days !== null) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {days !== null && (
            <span
              title={quiet ? t("quietTitle", { days }) : t("stageDays", { days })}
              className={cn(
                "inline-flex h-6 items-center gap-1 rounded-full px-2 text-xs font-medium tabular-nums",
                quiet
                  ? "bg-[var(--landing-accent-soft)] text-[var(--landing-accent-dark)]"
                  : "bg-surface-2 text-muted-foreground"
              )}
            >
              <ClockIcon size={12} aria-hidden="true" />
              <span aria-hidden="true">{quiet ? t("quiet", { days }) : t("stageDaysShort", { days })}</span>
              <span className="sr-only">{quiet ? t("quietTitle", { days }) : t("stageDays", { days })}</span>
            </span>
          )}
          {readyToApply && (
            <span className="inline-flex h-6 items-center gap-1 rounded-full bg-[var(--landing-accent-soft)] px-2 text-xs font-medium text-[var(--landing-accent-dark)]">
              <PaperPlaneTiltIcon size={12} aria-hidden="true" />
              {t("readyToApply")}
            </span>
          )}
          {application.tailoredCVId && (
            <span className="inline-flex h-6 items-center gap-1 rounded-full bg-surface-2 px-2 text-xs font-medium text-muted-foreground">
              <FileTextIcon size={12} aria-hidden="true" />
              {t("cvLinked")}
            </span>
          )}
          {application.source && (
            <span className="inline-flex h-6 items-center rounded-full border border-line px-2 text-xs font-medium text-muted-foreground">
              {application.source}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
