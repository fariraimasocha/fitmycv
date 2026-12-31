"use client";

import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useSession } from "next-auth/react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import {
  WarningCircleIcon,
  DownloadSimpleIcon,
  BinocularsIcon,
  CalendarCheckIcon,
} from "@phosphor-icons/react";
import {
  DashboardPageShell,
  DashboardPageHeader,
  DashboardEmptyState,
  DashboardActivation,
  DashboardActivityChart,
  DashboardPipelineCard,
  HomeCardHeader,
  HomeJobLinkForm,
  HomeMatchesCard,
  HomeRecentCVs,
  HomeWeeklyGoal,
} from "@/components/dashboard";
import { trackEvent } from "@/lib/analytics";
import { buildWeeklyCounts, weekStartDates } from "@/lib/activity-series";
import Loader from "@/components/Loader";
import { getActivationSteps } from "@/lib/activation-steps";
import { dateLocale } from "@/i18n/routing";

const WEEKS = 12;

const noSubscribe = () => () => {};

// The server renders in UTC and has no idea of the visitor's clock, so
// anything that depends on local time is read on the client only. Server HTML
// says "Hello", leaves the date and relative days blank, and counts no weeks.
function getTimeOfDay() {
  const hour = new Date().getHours();
  if (hour < 12) return "morning";
  if (hour < 17) return "afternoon";
  return "evening";
}

function getFormattedDate(locale) {
  return new Date().toLocaleDateString(dateLocale(locale), {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

// Midnight today in the visitor's time zone. Stays the same number all day,
// so useSyncExternalStore sees a stable snapshot.
function getStartOfToday() {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  return start.getTime();
}

function formatRelativeDay(value, today, t, locale) {
  if (today === null) return "";
  const date = new Date(value);
  const start = new Date(today);
  const day = new Date(date);
  day.setHours(0, 0, 0, 0);
  const days = Math.round((start - day) / 86400000);
  if (days <= 0) return t("today");
  if (days === 1) return t("yesterday");
  if (days < 7) return t("daysAgo", { days });
  // today is null on the server, so this only runs in the visitor's browser.
  // react-doctor-disable-next-line react-doctor/no-locale-format-in-render
  return date.toLocaleDateString(dateLocale(locale), { day: "numeric", month: "short" });
}

const LOAD_ERROR = "Couldn't load this page. Refresh and try again.";

async function fetchData(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(LOAD_ERROR);
  return res.json();
}

async function fetchTailoredCVs() {
  const json = await fetchData("/api/tailored-cv");
  if (!Array.isArray(json.data)) {
    throw new Error("Tailored CV response did not contain a list");
  }
  return json.data;
}

async function fetchCompanyResearch() {
  const json = await fetchData("/api/company-research");
  return json.data ?? json;
}

async function fetchReferenceCV() {
  return (await fetchData("/api/resume")).data ?? null;
}

async function fetchApplications() {
  return (await fetchData("/api/applications")).data ?? [];
}

function useWeeklyStats(tailoredCVs, researches, today) {
  return useMemo(() => {
    const cvs = tailoredCVs ?? [];
    const letters = cvs.filter((cv) => cv.hasCoverLetter);
    if (today === null) {
      const empty = new Array(WEEKS).fill(0);
      return {
        coverLetterCount: letters.length,
        cvWeekly: empty,
        letterWeekly: empty,
        researchWeekly: empty,
        weekStarts: [],
      };
    }
    return {
      coverLetterCount: letters.length,
      cvWeekly: buildWeeklyCounts(cvs, WEEKS, today),
      letterWeekly: buildWeeklyCounts(letters, WEEKS, today),
      researchWeekly: buildWeeklyCounts(researches, WEEKS, today),
      weekStarts: weekStartDates(WEEKS, today),
    };
  }, [tailoredCVs, researches, today]);
}

// Sits in the tinted panel beside Applications.
function ResearchPanel({ briefs, today }) {
  const t = useTranslations("dashboard.home");
  const locale = useLocale();
  const hasBriefs = briefs.length > 0;
  return (
    <>
      <HomeCardHeader
        small
        title={t("research.title")}
        description={hasBriefs ? t("research.description") : t("research.emptyDescription")}
        href={hasBriefs ? "/dashboard/company-research" : undefined}
        linkLabel={t("viewAll")}
      />
      {hasBriefs ? (
        <ul className="mt-4 flex flex-col divide-y divide-line">
          {briefs.map((brief) => (
            <li key={brief._id}>
              <Link href={`/dashboard/company-research/${brief._id}`} className="group flex items-center gap-3 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink-0 group-hover:underline">
                    {brief.companyName || t("research.unnamed")}
                  </span>
                  {brief.jobTitle && (
                    <span className="mt-1 block truncate text-xs text-ink-2">{brief.jobTitle}</span>
                  )}
                </span>
                <span className="shrink-0 text-end text-xs tabular-nums text-ink-2">
                  {formatRelativeDay(brief.createdAt, today, t, locale)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-6 flex flex-1 flex-col items-start justify-between gap-6">
          <p className="text-sm leading-6 text-ink-2">{t("research.empty")}</p>
          <Link href="/dashboard/company-research" className="dashboard-secondary-btn">
            {t("research.cta")}
          </Link>
        </div>
      )}
    </>
  );
}

function useDashboardData(isPremium, today) {
  const tailoredQuery = useQuery({
    queryKey: ["tailored-cvs"],
    queryFn: fetchTailoredCVs,
  });

  const researchQuery = useQuery({
    queryKey: ["company-research"],
    // Behind requirePremium too. Free accounts only ever got a 402 here.
    enabled: isPremium,
    queryFn: fetchCompanyResearch,
  });

  const { data: referenceCV, isLoading: referenceCVLoading } = useQuery({
    queryKey: ["resume"],
    queryFn: fetchReferenceCV,
  });

  // /api/applications is behind requirePremium, so only premium accounts
  // fetch it. The pipeline card shows an upgrade nudge for everyone else.
  const applicationsQuery = useQuery({
    queryKey: ["applications"],
    enabled: isPremium,
    queryFn: fetchApplications,
  });

  const tailoredCVs = tailoredQuery.data;
  const tailoredCount = tailoredCVs?.length ?? 0;
  const researchKnown =
    !researchQuery.isLoading &&
    !researchQuery.isError &&
    Array.isArray(researchQuery.data);
  const researches = useMemo(
    () => (researchKnown ? researchQuery.data : []),
    [researchKnown, researchQuery.data],
  );
  const stats = useWeeklyStats(tailoredCVs, researches, today);

  const recentCVs = useMemo(
    () =>
      [...(tailoredCVs ?? [])]
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, 5),
    [tailoredCVs],
  );

  const recentResearch = useMemo(
    () =>
      [...researches]
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, 4),
    [researches],
  );

  const applications = applicationsQuery.data;
  const activationSteps = useMemo(() => {
    const done = {
      resume: Boolean(referenceCV),
      tailor: tailoredCount > 0,
      applications: (applications?.length ?? 0) > 0,
    };
    return getActivationSteps(isPremium).map((step) => ({
      ...step,
      done: done[step.key],
    }));
  }, [referenceCV, tailoredCount, applications, isPremium]);

  // Hold the checklist back until both queries have answered, so a completed
  // user does not see it flash on every dashboard load.
  const showActivation =
    !referenceCVLoading &&
    !tailoredQuery.isLoading &&
    !tailoredQuery.isError &&
    activationSteps.some((step) => !step.done);

  return {
    tailoredQuery,
    tailoredCount,
    isFirstUse:
      tailoredQuery.isSuccess &&
      Array.isArray(tailoredCVs) &&
      tailoredCVs.length === 0,
    researchCount: researchKnown ? researches.length : null,
    stats,
    recentCVs,
    recentResearch,
    applications,
    applicationsLoading: isPremium && applicationsQuery.isLoading,
    activationSteps,
    showActivation,
    hasCV: referenceCVLoading || Boolean(referenceCV),
    referenceCV,
  };
}

function DashboardContent({ data, today, isPremium }) {
  const t = useTranslations("dashboard.home");
  const locale = useLocale();
  const { tailoredQuery, stats, tailoredCount, researchCount } = data;

  // The all-time totals ride on the chart, so there is no separate Totals card.
  const series = useMemo(
    () => [
      { id: "cvs", label: t("series.cvs"), counts: stats.cvWeekly, total: tailoredCount },
      {
        id: "letters",
        label: t("series.letters"),
        counts: stats.letterWeekly,
        total: stats.coverLetterCount,
      },
      {
        id: "research",
        label: t("series.research"),
        counts: stats.researchWeekly,
        total: researchCount ?? t("totals.na"),
      },
    ],
    [stats, t, tailoredCount, researchCount],
  );

  if (tailoredQuery.isLoading) {
    return <Loader fullPage={false} className="min-h-50" />;
  }
  if (tailoredQuery.isError) {
    return (
      <DashboardEmptyState
        icon={WarningCircleIcon}
        title={t("error.title")}
        description={t("error.description")}
        actionLabel={tailoredQuery.isFetching ? t("error.retrying") : t("error.retry")}
        onAction={() => tailoredQuery.refetch()}
        actionDisabled={tailoredQuery.isFetching}
        delay={0.05}
        className="min-h-50"
      />
    );
  }
  if (data.isFirstUse) return null;

  return (
    <>
      <HomeRecentCVs
        cvs={data.recentCVs}
        formatDay={(value) => formatRelativeDay(value, today, t, locale)}
        delay={0.15}
      />
      <DashboardPipelineCard
        applications={data.applications}
        isPremium={isPremium}
        isLoading={data.applicationsLoading}
        aside={<ResearchPanel briefs={data.recentResearch} today={today} />}
        delay={0.2}
      />
      {/* Looking back comes after everything there is to do. */}
      <DashboardActivityChart series={series} weekStarts={stats.weekStarts} delay={0.25} />
    </>
  );
}

// Teal's top band: one line on what Pro adds and one button. Free users only,
// and the three perks are all on the upgrade page's feature list.
const PRO_PERKS = [
  { key: "pdf", icon: DownloadSimpleIcon },
  { key: "research", icon: BinocularsIcon },
  { key: "matches", icon: CalendarCheckIcon },
];

function ProBanner() {
  const t = useTranslations("dashboard.home.proBanner");
  return (
    <div className="flex flex-col gap-4 rounded-plate bg-dash-ink p-5 text-dash-surface sm:p-8 lg:flex-row lg:px-10 lg:items-center lg:justify-between">
      <p className="font-outfit text-2xl font-semibold tracking-[-0.01em] text-balance">{t("title")}</p>
      <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        {PRO_PERKS.map(({ key, icon: Icon }) => (
          <li key={key} className="flex items-center gap-2">
            <Icon size={16} aria-hidden="true" />
            {t(`perks.${key}`)}
          </li>
        ))}
      </ul>
      <Link
        href="/dashboard/upgrade"
        className="inline-flex h-10 shrink-0 items-center justify-center self-start rounded-control bg-dash-surface px-4 text-sm font-medium text-dash-ink transition-colors hover:bg-dash-line lg:self-auto"
      >
        {t("action")}
      </Link>
    </div>
  );
}

export default function DashboardHome() {
  const t = useTranslations("dashboard.home");
  const locale = useLocale();
  const { data: session } = useSession();
  const formattedDate = useSyncExternalStore(
    noSubscribe,
    () => getFormattedDate(locale),
    () => "\u00a0",
  );
  const greeting = useSyncExternalStore(noSubscribe, getTimeOfDay, () => "default");
  const today = useSyncExternalStore(noSubscribe, getStartOfToday, () => null);
  const firstName = session?.user?.name?.split(" ")[0];
  const isPremium = Boolean(session?.user?.isPremium);
  const data = useDashboardData(isPremium, today);
  const { activationSteps, showActivation, hasCV } = data;
  // The job link card already covers the "Add your CV" and "Tailor" steps, each
  // with its own primary button, so the checklist only shows for what is left.
  const nowStep = activationSteps.find((step) => !step.done);
  const showChecklist = showActivation && nowStep?.key === "applications";

  const visitTracked = useRef(false);
  useEffect(() => {
    if (visitTracked.current) return;
    visitTracked.current = true;
    trackEvent("dashboard_visit");
  }, []);

  return (
    <DashboardPageShell>
      <DashboardPageHeader inline
        title={
          <span suppressHydrationWarning>
            {firstName
              ? t(`greeting.${greeting}`, { name: firstName })
              : t(`greetingNoName.${greeting}`)}
          </span>
        }
        meta={formattedDate}
      />

      <HomeJobLinkForm hasCV={hasCV} cv={data.referenceCV} />

      {/* What to apply to next, and how this week is going. */}
      <HomeMatchesCard hasCV={hasCV} aside={<HomeWeeklyGoal delay={0.15} />} delay={0.1} />

      {showChecklist && <DashboardActivation steps={activationSteps} />}

      <DashboardContent data={data} today={today} isPremium={isPremium} />

      {/* The upsell closes the page. It used to open it, which put a dark ad
          above the one action this page is for. */}
      {session?.user && !isPremium && <ProBanner />}
    </DashboardPageShell>
  );
}
