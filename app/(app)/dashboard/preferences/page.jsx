"use client";

import { useState, useMemo } from "react";
import { useSession } from "next-auth/react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTranslations } from "next-intl";
import {
  XIcon,
  CrownIcon,
  CheckIcon,
  FloppyDiskIcon,
  SpinnerGapIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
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
import { COUNTRIES } from "@/lib/countries";
import Loader from "@/components/Loader";
import {
  DashboardPageShell,
  DashboardPageHeader,
  DashboardPanel,
  DashboardEmptyState,
} from "@/components/dashboard";
import { cn } from "@/lib/utils";

const MAX_TITLES = 10;

// One settings card, divided into titled sections. Rows put the label on the
// left and the control on the right from sm up; phones stack them.
function Section({ id, title, description, aside, children }) {
  return (
    <section aria-labelledby={`${id}-title`} className="flex flex-col border-t border-line first:border-t-0">
      <div className="flex items-start justify-between gap-4 px-4 pt-5 pb-4 sm:px-6">
        <div className="min-w-0">
          <h2 id={`${id}-title`} className="font-outfit">
            <span className="text-base font-semibold text-foreground">{title}</span>
          </h2>
          {description && (
            <p className="mt-1 text-sm leading-5 text-muted-foreground">{description}</p>
          )}
        </div>
        {aside}
      </div>
      <div className="flex flex-col divide-y divide-line border-t border-line">{children}</div>
    </section>
  );
}

function Row({ label, htmlFor, hint, children }) {
  return (
    <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-6">
      <div className="min-w-0">
        <Label htmlFor={htmlFor} className="text-sm font-medium">
          {label}
        </Label>
        {hint && <p className="mt-1 text-xs leading-5 text-muted-foreground">{hint}</p>}
      </div>
      <div className="flex shrink-0 items-center">{children}</div>
    </div>
  );
}

function LoadingPanels() {
  return (
    <div className="flex flex-col gap-4" aria-hidden="true">
      <div className="tool-skeleton h-96 rounded-plate" />
      <div className="tool-skeleton h-14 rounded-plate" />
    </div>
  );
}

// Saved values with the same defaults the API applies, so a fresh account
// reads as "All changes saved" instead of "Unsaved changes".
function readPrefs(prefs) {
  return {
    titles: prefs?.titles ?? [],
    country: prefs?.country ?? "us",
    remoteOnly: prefs ? prefs.remoteOnly !== false : true,
    emailDigest: prefs ? prefs.emailDigest !== false : true,
  };
}

// The form seeds its state from `prefs` once on mount. It only renders after
// the query has settled, so the seed is the saved record. After a save the
// refetched `prefs` feeds `saved`, which is what the status text compares to.
function PreferencesForm({ prefs }) {
  const t = useTranslations("dashboard.preferences");
  const queryClient = useQueryClient();
  const saved = useMemo(() => readPrefs(prefs), [prefs]);

  const [titles, setTitles] = useState(saved.titles);
  const [titleInput, setTitleInput] = useState("");
  const [country, setCountry] = useState(saved.country);
  const [remoteOnly, setRemoteOnly] = useState(saved.remoteOnly);
  const [emailDigest, setEmailDigest] = useState(saved.emailDigest);

  const mutation = useMutation({
    mutationFn: async (payload) => {
      const res = await fetch("/api/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(t("saveChangesError"));
      return (await res.json()).data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["preferences"] });
      toast.success(t("saved"));
    },
    onError: () => toast.error(t("saveError")),
  });

  const isDirty =
    titles.length !== saved.titles.length ||
    titles.some((title, i) => title !== saved.titles[i]) ||
    country !== saved.country ||
    remoteOnly !== saved.remoteOnly ||
    emailDigest !== saved.emailDigest;

  function addTitle() {
    const title = titleInput.trim();
    if (!title || titles.includes(title) || titles.length >= MAX_TITLES) {
      setTitleInput("");
      return;
    }
    setTitles([...titles, title]);
    setTitleInput("");
  }

  function handleSubmit(event) {
    event.preventDefault();
    mutation.mutate({ titles, country, remoteOnly, emailDigest });
  }

  const atLimit = titles.length >= MAX_TITLES;

  return (
    <form onSubmit={handleSubmit} className="flex w-full max-w-3xl flex-col gap-4">
      <DashboardPanel pad={false} delay={0.05}>
        <Section
          id="target-roles"
          title={t("targetRoles")}
          description={t("targetRolesDescription")}
          aside={
            <span className="shrink-0 pt-0.5 text-xs tabular-nums text-muted-foreground">
              {t("titleCount", { count: titles.length, max: MAX_TITLES })}
            </span>
          }
        >
          <div className="px-4 py-4 sm:px-6">
            {titles.length > 0 && (
              <ul className="mb-3 flex flex-wrap gap-2">
                {titles.map((title) => (
                  <li
                    key={title}
                    className="inline-flex h-7 items-center gap-1 rounded-full border border-line bg-surface-2 ps-2.5 pe-0.5 text-xs text-foreground"
                  >
                    <span className="max-w-60 truncate">{title}</span>
                    <button
                      type="button"
                      onClick={() => setTitles(titles.filter((x) => x !== title))}
                      className="inline-flex size-5 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                      aria-label={t("removeTitle", { title })}
                    >
                      <XIcon size={10} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                id="title-input"
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addTitle();
                  }
                }}
                placeholder={t("jobTitlePlaceholder")}
                aria-label={t("jobTitle")}
                disabled={atLimit}
                className="h-control flex-1"
              />
              <button
                type="button"
                onClick={addTitle}
                disabled={atLimit || !titleInput.trim()}
                className="dashboard-secondary-btn shrink-0"
              >
                {t("addTitle")}
              </button>
            </div>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              {atLimit ? t("limitReached") : t("addTitleHint")}
            </p>
          </div>
        </Section>

        <Section id="job-market" title={t("jobMarket")} description={t("jobMarketDescription")}>
          <Row label={t("country")} htmlFor="country" hint={t("countryHint")}>
            <Select value={country} onValueChange={setCountry}>
              <SelectTrigger
                id="country"
                className="h-control w-full border-line bg-surface-1 data-[size=default]:h-control sm:w-56"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {COUNTRIES.map((c) => (
                  <SelectItem key={c.code} value={c.code}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Row>
          <Row label={t("remoteOnly")} htmlFor="remoteOnly" hint={t("remoteOnlyDescription")}>
            <Switch id="remoteOnly" checked={remoteOnly} onCheckedChange={setRemoteOnly} />
          </Row>
        </Section>

        <Section id="email" title={t("email")} description={t("emailDescription")}>
          <Row label={t("emailDigest")} htmlFor="emailDigest" hint={t("emailDigestDescription")}>
            <Switch id="emailDigest" checked={emailDigest} onCheckedChange={setEmailDigest} />
          </Row>
        </Section>
      </DashboardPanel>

      <div className="sticky bottom-3 z-10 flex items-center justify-between gap-3 rounded-plate border border-line bg-surface-1/95 px-3 py-3 backdrop-blur-md sm:bottom-4 sm:px-4">
        <p
          className={cn(
            "flex items-center gap-2 text-xs font-medium",
            isDirty ? "text-[var(--landing-accent-dark)]" : "text-muted-foreground",
          )}
          aria-live="polite"
        >
          {isDirty ? (
            <>
              <span
                className="h-1.5 w-1.5 rounded-full bg-[var(--landing-accent)]"
                aria-hidden="true"
              />
              {t("unsaved")}
            </>
          ) : (
            <>
              <CheckIcon size={14} aria-hidden="true" />
              {t("allSaved")}
            </>
          )}
        </p>
        <button
          type="submit"
          disabled={!isDirty || mutation.isPending}
          className="dashboard-primary-btn"
        >
          {mutation.isPending ? (
            <>
              <SpinnerGapIcon size={16} className="animate-spin" aria-hidden="true" />
              {t("saving")}
            </>
          ) : (
            <>
              <FloppyDiskIcon size={16} aria-hidden="true" />
              {t("savePreferences")}
            </>
          )}
        </button>
      </div>
    </form>
  );
}

export default function PreferencesPage() {
  const t = useTranslations("dashboard.preferences");
  const { data: session, status } = useSession();
  const isPremium = !!session?.user?.isPremium;

  const {
    data: prefs,
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ["preferences"],
    queryFn: async () => {
      const res = await fetch("/api/preferences");
      if (!res.ok) throw new Error(t("loadError"));
      const json = await res.json();
      return json.data;
    },
    enabled: isPremium,
  });

  if (status === "loading") return <Loader />;

  if (!isPremium) {
    return (
      <DashboardPageShell>
        <DashboardPageHeader title={t("title")} description={t("description")} />
        <DashboardEmptyState
          icon={CrownIcon}
          title={t("proTitle")}
          description={t("proDescription")}
          actionLabel={t("proAction")}
          actionHref="/dashboard/upgrade"
          secondaryLabel={t("backHome")}
          secondaryHref="/dashboard"
        />
      </DashboardPageShell>
    );
  }

  if (isLoading) {
    return (
      <DashboardPageShell>
        <DashboardPageHeader title={t("title")} description={t("description")} />
        <LoadingPanels />
      </DashboardPageShell>
    );
  }

  if (isError) {
    return (
      <DashboardPageShell>
        <DashboardPageHeader title={t("title")} description={t("description")} />
        <DashboardEmptyState
          icon={WarningCircleIcon}
          title={t("loadFailedTitle")}
          description={t("loadFailedDescription")}
          actionLabel={isFetching ? t("retrying") : t("tryAgain")}
          onAction={() => refetch()}
          actionDisabled={isFetching}
        />
      </DashboardPageShell>
    );
  }

  return (
    <DashboardPageShell>
      <DashboardPageHeader title={t("title")} description={t("description")} />
      <PreferencesForm prefs={prefs} />
    </DashboardPageShell>
  );
}
