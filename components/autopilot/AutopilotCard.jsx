"use client";

import Link from "next/link";
import { signIn, useSession } from "next-auth/react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  ArrowRightIcon,
  GoogleLogoIcon,
  LightningIcon,
  SpinnerGapIcon,
} from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { DashboardPanel } from "@/components/dashboard";
import { useAutopilot, useUpdateAutopilot } from "./hooks";

export function AutopilotCard({ className }) {
  const t = useTranslations("dashboard.autopilot");
  const { data: session } = useSession();
  const isPremium = Boolean(session?.user?.isPremium);
  const { data, isLoading } = useAutopilot({ enabled: isPremium });
  const update = useUpdateAutopilot();

  if (!isPremium) {
    return (
      <DashboardPanel className={className}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control border border-line bg-surface-2 text-dash-accent">
              <LightningIcon size={18} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-app-label font-semibold text-ink-0">{t("card.lockedTitle")}</p>
              <p className="mt-1 text-app-caption text-ink-3">{t("card.lockedDescription")}</p>
            </div>
          </div>
          <Link href="/dashboard/upgrade" className="dashboard-secondary-btn shrink-0">
            {t("card.lockedAction")}
          </Link>
        </div>
      </DashboardPanel>
    );
  }

  const settings = data?.settings;
  const gmail = data?.gmail;
  const enabled = Boolean(settings?.enabled);

  return (
    <DashboardPanel className={className}>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-control border border-line bg-surface-2 text-dash-accent">
              <LightningIcon size={18} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-app-label font-semibold text-ink-0">{t("card.title")}</p>
              <p className="mt-1 text-app-caption text-ink-3">{t("card.description")}</p>
            </div>
          </div>
          {isLoading ? (
            <SpinnerGapIcon size={18} className="animate-spin text-ink-3" aria-hidden="true" />
          ) : (
            <Switch
              checked={enabled}
              disabled={update.isPending || !data}
              aria-label={t("card.toggleLabel")}
              onCheckedChange={(checked) =>
                update.mutate(
                  { enabled: checked },
                  { onSuccess: () => toast.success(checked ? t("card.toggleOn") : t("card.toggleOff")) }
                )
              }
            />
          )}
        </div>

        {data && (
          <p className="text-app-caption text-ink-3">
            {enabled
              ? t("card.statusOn", { cap: settings?.dailyCap ?? 0 })
              : t("card.statusOff")}
          </p>
        )}

        {!data ? (
          <Link
            href="/dashboard/autopilot"
            className="inline-flex items-center gap-1 text-app-caption font-medium text-ink-2 transition-colors hover:text-ink-0"
          >
            {t("card.manage")}
            <ArrowRightIcon size={12} aria-hidden="true" />
          </Link>
        ) : !gmail?.connected ? (
          <div className="flex flex-col gap-3 rounded-control border border-dashed border-line bg-surface-1 px-3 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-app-caption text-ink-2">{t("card.connectHint")}</p>
            <Button
              type="button"
              variant="secondary"
              size="app-sm"
              onClick={() => signIn("google-gmail", { callbackUrl: "/dashboard/jobs" })}
            >
              <GoogleLogoIcon size={14} aria-hidden="true" />
              {t("card.connectGmail")}
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 text-app-caption text-ink-3">
            <span className="min-w-0 truncate">
              {gmail.email ? t("card.connectedAs", { email: gmail.email }) : t("card.connected")}
            </span>
            <Link
              href="/dashboard/autopilot"
              className="inline-flex shrink-0 items-center gap-1 font-medium text-ink-2 transition-colors hover:text-ink-0"
            >
              {t("card.manage")}
              <ArrowRightIcon size={12} aria-hidden="true" />
            </Link>
          </div>
        )}

        {enabled && (
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-app-caption text-ink-3">
            <span>{t("card.todayPrepared", { count: data?.counts?.prepared ?? 0 })}</span>
            <span>{t("card.todayEmailed", { count: data?.counts?.emailed ?? 0 })}</span>
            {data?.counts?.needsReview > 0 && (
              <Link href="/dashboard/autopilot" className="font-medium text-dash-accent">
                {t("card.needsReview", { count: data.counts.needsReview })}
              </Link>
            )}
          </div>
        )}
      </div>
    </DashboardPanel>
  );
}
