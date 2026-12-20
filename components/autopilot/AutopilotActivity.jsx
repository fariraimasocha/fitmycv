"use client";

import Link from "next/link";
import { useState } from "react";
import { useTranslations } from "next-intl";
import {
  ArrowSquareOutIcon,
  EnvelopeSimpleIcon,
  MinusCircleIcon,
  PaperPlaneTiltIcon,
  PenIcon,
  SpinnerGapIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DashboardEmptyState,
  DashboardLoadError,
  DashboardPanel,
  DashboardPanelHeader,
} from "@/components/dashboard";
import { useAutopilotActivity, useInboxAction, useRunAutopilot } from "./hooks";

const KIND_ICON = {
  claimed: SpinnerGapIcon,
  prepared: PenIcon,
  emailed: PaperPlaneTiltIcon,
  skipped: MinusCircleIcon,
  failed: WarningCircleIcon,
};

const KIND_TITLE = {
  claimed: "kindClaimed",
  prepared: "kindPrepared",
  emailed: "kindEmailed",
  skipped: "kindSkipped",
  failed: "kindFailed",
};

function when(value) {
  if (!value) return "";
  return new Date(value).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function EventRow({ event }) {
  const t = useTranslations("dashboard.autopilot");
  const Icon = KIND_ICON[event.kind] ?? SpinnerGapIcon;
  const name = event.jobTitle || event.jobCompany || "";
  const title = t(`activity.${KIND_TITLE[event.kind] ?? "kindClaimed"}`, { title: name || t("activity.untitled") });

  return (
    <li className="flex gap-3 py-3 first:pt-0 last:pb-0">
      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line bg-surface-2 text-ink-2">
        <Icon size={14} aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-app-label font-medium text-ink-0">{title}</p>
        {event.detail && <p className="mt-0.5 text-app-caption text-ink-3">{event.detail}</p>}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <span className="text-app-caption tabular-nums text-ink-3">{when(event.createdAt)}</span>
        {event.applicationId && (
          <Link
            href={`/dashboard/applications/${event.applicationId}`}
            className="inline-flex items-center gap-1 text-app-caption font-medium text-ink-2 hover:text-ink-0"
          >
            {t("activity.viewApplication")}
            <ArrowSquareOutIcon size={12} aria-hidden="true" />
          </Link>
        )}
      </div>
    </li>
  );
}

function InboxRow({ event, applications }) {
  const t = useTranslations("dashboard.autopilot");
  const [applicationId, setApplicationId] = useState("");
  const action = useInboxAction();

  return (
    <li className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0">
      <div className="flex min-w-0 items-start gap-3">
        <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line bg-surface-2 text-ink-2">
          <EnvelopeSimpleIcon size={14} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-app-label font-medium text-ink-0">{event.subject || t("inbox.noSubject")}</p>
          <p className="mt-0.5 truncate text-app-caption text-ink-3">
            {event.from}
            {event.kind && event.kind !== "other" ? ` · ${t(`inbox.kind.${event.kind}`)}` : ""}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 ps-10">
        <Select value={applicationId} onValueChange={setApplicationId}>
          <SelectTrigger className="h-8 min-w-48 flex-1 text-app-caption">
            <SelectValue placeholder={t("inbox.chooseApplication")} />
          </SelectTrigger>
          <SelectContent>
            {applications.map((application) => (
              <SelectItem key={application._id} value={application._id}>
                {application.jobTitle} · {application.jobCompany}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          type="button"
          size="app-sm"
          variant="secondary"
          disabled={!applicationId || action.isPending}
          onClick={() =>
            action.mutate({ id: event._id, action: "link", applicationId })
          }
        >
          {t("inbox.link")}
        </Button>
        <Button
          type="button"
          size="app-sm"
          variant="tertiary"
          disabled={action.isPending}
          onClick={() => action.mutate({ id: event._id, action: "ignore" })}
        >
          {t("inbox.ignore")}
        </Button>
      </div>
    </li>
  );
}

export function AutopilotActivity() {
  const t = useTranslations("dashboard.autopilot");
  const query = useAutopilotActivity();
  const run = useRunAutopilot();

  const events = query.data?.events ?? [];
  const inbox = query.data?.inbox ?? [];
  const applications = query.data?.applications ?? [];

  return (
    <>
      <DashboardPanel>
        <DashboardPanelHeader
          title={t("activity.title")}
          description={t("activity.description")}
          action={
            <Button
              type="button"
              size="app-sm"
              variant="secondary"
              disabled={run.isPending}
              onClick={() => run.mutate()}
            >
              {run.isPending && <SpinnerGapIcon size={14} className="animate-spin" aria-hidden="true" />}
              {run.isPending ? t("activity.running") : t("activity.runNow")}
            </Button>
          }
        />
        {query.isLoading ? (
          <div className="mt-4 flex flex-col gap-2" aria-hidden="true">
            <div className="tool-skeleton h-10 rounded-control" />
            <div className="tool-skeleton h-10 rounded-control" />
            <div className="tool-skeleton h-10 rounded-control" />
          </div>
        ) : query.isError ? (
          <div className="mt-4">
            <DashboardLoadError query={query} compact />
          </div>
        ) : events.length === 0 ? (
          <div className="mt-4">
            <DashboardEmptyState
              icon={PaperPlaneTiltIcon}
              title={t("activity.emptyTitle")}
              description={t("activity.emptyDescription")}
              compact
            />
          </div>
        ) : (
          <ul className="mt-3 flex flex-col divide-y divide-line">
            {events.map((event) => (
              <EventRow key={event._id} event={event} />
            ))}
          </ul>
        )}
      </DashboardPanel>

      <DashboardPanel>
        <DashboardPanelHeader title={t("inbox.title")} description={t("inbox.description")} />
        {inbox.length === 0 ? (
          <div className="mt-4">
            <DashboardEmptyState
              icon={EnvelopeSimpleIcon}
              title={t("inbox.emptyTitle")}
              description={t("inbox.emptyDescription")}
              compact
            />
          </div>
        ) : (
          <ul className="mt-3 flex flex-col divide-y divide-line">
            {inbox.map((event) => (
              <InboxRow key={event._id} event={event} applications={applications} />
            ))}
          </ul>
        )}
      </DashboardPanel>
    </>
  );
}
