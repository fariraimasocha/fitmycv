"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  CheckCircleIcon,
  GoogleLogoIcon,
  MagnifyingGlassIcon,
  PaperPlaneTiltIcon,
  PenIcon,
  SpinnerGapIcon,
  WarningCircleIcon,
  XIcon,
} from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DashboardLoadError,
  DashboardPageHeader,
  DashboardPageShell,
  DashboardPanel,
  DashboardPanelHeader,
} from "@/components/dashboard";
import { AutopilotActivity } from "./AutopilotActivity";
import { useAutopilot, useDisconnectGmail, useUpdateAutopilot } from "./hooks";

const HOW_IT_WORKS_KEY = "fitmycv:autopilot-how-it-works-dismissed";

function HowItWorks({ lastRunAt }) {
  const t = useTranslations("dashboard.autopilot");
  // Dismissed once, gone for good in this browser. The explainer is for the
  // first visit, not a permanent block above the settings.
  const [dismissed, setDismissed] = useState(() => {
    if (typeof window === "undefined") return false;
    try {
      return window.localStorage.getItem(HOW_IT_WORKS_KEY) === "1";
    } catch {
      return false;
    }
  });
  const steps = [
    { key: "matches", icon: MagnifyingGlassIcon },
    { key: "tailor", icon: PenIcon },
    { key: "track", icon: PaperPlaneTiltIcon },
  ];
  const lastCheck = lastRunAt
    ? t("activity.lastCheck", {
        date: new Date(lastRunAt).toLocaleString(undefined, {
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }),
      })
    : t("activity.neverRun");

  if (dismissed) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(HOW_IT_WORKS_KEY, "1");
    } catch {}
  };

  return (
    <DashboardPanel>
      <DashboardPanelHeader
        title={t("howItWorks.title")}
        action={
          <span className="flex shrink-0 items-center gap-3">
            <span className="text-app-caption text-ink-3">{lastCheck}</span>
            <button
              type="button"
              onClick={dismiss}
              aria-label={t("howItWorks.dismiss")}
              className="flex size-7 items-center justify-center rounded-control text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              <XIcon size={14} aria-hidden="true" />
            </button>
          </span>
        }
      />
      <ol className="mt-4 grid gap-4 sm:grid-cols-3 sm:gap-6">
        {steps.map(({ key, icon: Icon }, index) => (
          <li key={key} className="flex flex-col gap-2">
            <span className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-surface-2 text-[11px] font-semibold tabular-nums text-ink-2">
                {index + 1}
              </span>
              <Icon size={16} className="text-dash-accent" aria-hidden="true" />
            </span>
            <p className="text-app-label font-semibold text-ink-0">
              {t(`howItWorks.${key}.title`)}
            </p>
            <p className="text-app-caption leading-5 text-ink-3">
              {t(`howItWorks.${key}.body`)}
            </p>
          </li>
        ))}
      </ol>
    </DashboardPanel>
  );
}

function GmailPanel({ gmail }) {
  const t = useTranslations("dashboard.autopilot");
  const disconnect = useDisconnectGmail();
  const [confirming, setConfirming] = useState(false);

  return (
    <DashboardPanel>
      <DashboardPanelHeader title={t("gmail.title")} description={t("gmail.description")} />
      {!gmail?.connected ? (
        <div className="mt-4 flex flex-col gap-3 rounded-control border border-dashed border-line bg-surface-1 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-app-caption text-ink-2">{t("gmail.connectHint")}</p>
          <Button
            type="button"
            variant="secondary"
            size="app-sm"
            onClick={() => signIn("google-gmail", { callbackUrl: "/dashboard/autopilot" })}
          >
            <GoogleLogoIcon size={14} aria-hidden="true" />
            {t("gmail.connect")}
          </Button>
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="min-w-0 truncate text-app-label font-medium text-ink-0">
              {gmail.email ? t("gmail.connectedAs", { email: gmail.email }) : t("gmail.connected")}
            </p>
            {confirming ? (
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="app-sm"
                  variant="danger"
                  disabled={disconnect.isPending}
                  onClick={() =>
                    disconnect.mutate(undefined, { onSuccess: () => setConfirming(false) })
                  }
                >
                  {t("gmail.disconnectConfirm")}
                </Button>
                <Button type="button" size="app-sm" variant="tertiary" onClick={() => setConfirming(false)}>
                  {t("gmail.cancel")}
                </Button>
              </div>
            ) : (
              <Button type="button" size="app-sm" variant="tertiary" onClick={() => setConfirming(true)}>
                {t("gmail.disconnect")}
              </Button>
            )}
          </div>
          <div className="flex flex-wrap gap-2 text-app-caption">
            {gmail.canRead ? (
              <span className="inline-flex items-center gap-1 text-ink-2">
                <CheckCircleIcon size={13} className="text-dash-accent" aria-hidden="true" />
                {t("gmail.canRead")}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-ink-3">
                <WarningCircleIcon size={13} aria-hidden="true" />
                {t("gmail.noRead")}
              </span>
            )}
            {gmail.canSend ? (
              <span className="inline-flex items-center gap-1 text-ink-2">
                <CheckCircleIcon size={13} className="text-dash-accent" aria-hidden="true" />
                {t("gmail.canSend")}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-ink-3">
                <WarningCircleIcon size={13} aria-hidden="true" />
                {t("gmail.noSend")}
              </span>
            )}
          </div>
        </div>
      )}
    </DashboardPanel>
  );
}

function SettingsForm({ settings, gmail, hasCv }) {
  const t = useTranslations("dashboard.autopilot");
  const update = useUpdateAutopilot();
  const [enabled, setEnabled] = useState(Boolean(settings.enabled));
  const [mode, setMode] = useState(settings.mode);
  const [minScore, setMinScore] = useState(String(settings.minScore));
  const [dailyCap, setDailyCap] = useState(String(settings.dailyCap));
  const [excluded, setExcluded] = useState(settings.excludedCompanies.join(", "));

  const submit = (event) => {
    event.preventDefault();
    update.mutate(
      {
        enabled,
        mode,
        minScore: Number(minScore),
        dailyCap: Number(dailyCap),
        excludedCompanies: excluded.split(",").map((company) => company.trim()).filter(Boolean),
      },
      { onSuccess: () => toast.success(t("settings.saved")) }
    );
  };

  return (
    <DashboardPanel>
      <DashboardPanelHeader title={t("settings.title")} description={t("settings.description")} />
      <form className="mt-4 flex flex-col gap-5" onSubmit={submit}>
        <div className="flex items-center justify-between gap-4 rounded-control border border-line bg-surface-1 px-4 py-3">
          <div className="min-w-0">
            <Label htmlFor="autopilot-enabled" className="cursor-pointer text-app-label font-medium">
              {t("settings.enabled")}
            </Label>
            <p className="mt-1 text-app-caption text-ink-3">
              {!hasCv ? t("settings.needsCv") : t("settings.enabledHint")}
            </p>
          </div>
          <Switch
            id="autopilot-enabled"
            checked={enabled}
            disabled={!hasCv}
            onCheckedChange={setEnabled}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="autopilot-mode">{t("settings.mode")}</Label>
            <Select value={mode} onValueChange={setMode}>
              <SelectTrigger id="autopilot-mode">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="prepare">{t("settings.modePrepare")}</SelectItem>
                <SelectItem value="email" disabled={!gmail?.canSend}>
                  {t("settings.modeEmail")}
                </SelectItem>
              </SelectContent>
            </Select>
            <p className="text-app-caption text-ink-3">
              {mode === "email" ? t("settings.modeEmailHint") : t("settings.modePrepareHint")}
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="autopilot-score">{t("settings.minScore")}</Label>
            <Input
              id="autopilot-score"
              type="number"
              min={0}
              max={100}
              value={minScore}
              onChange={(event) => setMinScore(event.target.value)}
            />
            <p className="text-app-caption text-ink-3">{t("settings.minScoreHint")}</p>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="autopilot-cap">{t("settings.dailyCap")}</Label>
            <Input
              id="autopilot-cap"
              type="number"
              min={1}
              max={10}
              value={dailyCap}
              onChange={(event) => setDailyCap(event.target.value)}
            />
            <p className="text-app-caption text-ink-3">{t("settings.dailyCapHint")}</p>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="autopilot-excluded">{t("settings.excludedCompanies")}</Label>
            <Input
              id="autopilot-excluded"
              value={excluded}
              placeholder={t("settings.excludedPlaceholder")}
              onChange={(event) => setExcluded(event.target.value)}
            />
            <p className="text-app-caption text-ink-3">{t("settings.excludedCompaniesHint")}</p>
          </div>
        </div>

        <div>
          <Button type="submit" variant="primary" size="app" disabled={update.isPending}>
            {update.isPending && <SpinnerGapIcon size={14} className="animate-spin" aria-hidden="true" />}
            {t("settings.save")}
          </Button>
        </div>
      </form>
    </DashboardPanel>
  );
}

export function AutopilotPanel() {
  const t = useTranslations("dashboard.autopilot");
  const query = useAutopilot();

  if (query.isLoading) {
    return (
      <DashboardPageShell>
        <DashboardPageHeader title={t("title")} description={t("description")} />
        <div className="flex flex-col gap-4" aria-hidden="true">
          <div className="tool-skeleton h-40 rounded-plate" />
          <div className="tool-skeleton h-64 rounded-plate" />
        </div>
      </DashboardPageShell>
    );
  }

  if (query.isError) {
    return (
      <DashboardPageShell>
        <DashboardPageHeader title={t("title")} description={t("description")} />
        <DashboardLoadError query={query} />
      </DashboardPageShell>
    );
  }

  const { settings, gmail, hasCv } = query.data;

  return (
    <DashboardPageShell>
      <DashboardPageHeader title={t("title")} description={t("description")} />
      <HowItWorks lastRunAt={settings.lastRunAt} />
      <GmailPanel gmail={gmail} />
      <SettingsForm
        key={`${settings.enabled}-${settings.mode}-${settings.minScore}-${settings.dailyCap}-${settings.excludedCompanies.join(",")}`}
        settings={settings}
        gmail={gmail}
        hasCv={hasCv}
      />
      <AutopilotActivity />
    </DashboardPageShell>
  );
}
