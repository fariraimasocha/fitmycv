"use client";

import { Suspense } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { BookmarkSimpleIcon, ListIcon, TargetIcon } from "@phosphor-icons/react";
import {
  DashboardPageShell,
  DashboardPageHeader,
  DashboardTabBar,
  CvMatchesCard,
  SavedJobsList,
} from "@/components/dashboard";
import JobsBrowser from "@/app/(site)/jobs/JobsBrowser";
import { AutopilotCard } from "@/components/autopilot/AutopilotCard";

// Three views: jobs ranked against the user's CV, the full feed from the public
// /jobs page, and saved jobs. The tab lives in ?tab= so a link can open any one.
const DESCRIPTION_KEYS = {
  "for-you": "forYouDescription",
  all: "description",
  saved: "savedDescription",
};

function JobsTabs() {
  const t = useTranslations("dashboard.jobs");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const param = searchParams.get("tab");
  const tab = param === "all" || param === "saved" ? param : "for-you";

  const setTab = (id) => {
    const params = new URLSearchParams(searchParams);
    if (id === "for-you") params.delete("tab");
    else params.set("tab", id);
    // One-time result of the email save link. Keeping it would repeat the toast.
    params.delete("saved");
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  return (
    <>
      <DashboardPageHeader title={t("title")} description={t(DESCRIPTION_KEYS[tab])} />
      <AutopilotCard />
      <DashboardTabBar
        className="max-sm:flex max-sm:[&>button]:flex-auto max-sm:[&>button]:px-1"
        ariaLabel={t("tabsLabel")}
        activeTab={tab}
        onTabChange={setTab}
        tabs={[
          { id: "for-you", label: t("tabForYou"), icon: <TargetIcon size={16} aria-hidden="true" /> },
          { id: "all", label: t("tabAll"), icon: <ListIcon size={16} aria-hidden="true" /> },
          { id: "saved", label: t("tabSaved"), icon: <BookmarkSimpleIcon size={16} aria-hidden="true" /> },
        ]}
      />
      <div role="tabpanel">
        {tab === "for-you" && <CvMatchesCard delay={0} />}
        {tab === "all" && <JobsBrowser className="flex flex-col gap-4" />}
        {tab === "saved" && <SavedJobsList />}
      </div>
    </>
  );
}

export default function DashboardJobsPage() {
  return (
    <DashboardPageShell>
      <Suspense fallback={null}>
        <JobsTabs />
      </Suspense>
    </DashboardPageShell>
  );
}
