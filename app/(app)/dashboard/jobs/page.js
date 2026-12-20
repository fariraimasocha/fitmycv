"use client";

import { Suspense } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ListIcon, TargetIcon } from "@phosphor-icons/react";
import {
  DashboardPageShell,
  DashboardPageHeader,
  DashboardTabBar,
  CvMatchesCard,
} from "@/components/dashboard";
import JobsBrowser from "@/app/(site)/jobs/JobsBrowser";
import { AutopilotCard } from "@/components/autopilot/AutopilotCard";

// Two views: jobs ranked against the user's CV, and the full feed from the
// public /jobs page. The tab lives in ?tab= so a link can open either one.
function JobsTabs() {
  const t = useTranslations("dashboard.jobs");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab") === "all" ? "all" : "for-you";

  const setTab = (id) => {
    const params = new URLSearchParams(searchParams);
    if (id === "all") params.set("tab", "all");
    else params.delete("tab");
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  return (
    <>
      <DashboardPageHeader
        title={t("title")}
        description={tab === "all" ? t("description") : t("forYouDescription")}
      />
      <AutopilotCard />
      <DashboardTabBar
        ariaLabel={t("tabsLabel")}
        activeTab={tab}
        onTabChange={setTab}
        tabs={[
          { id: "for-you", label: t("tabForYou"), icon: <TargetIcon size={16} aria-hidden="true" /> },
          { id: "all", label: t("tabAll"), icon: <ListIcon size={16} aria-hidden="true" /> },
        ]}
      />
      <div role="tabpanel">
        {tab === "all" ? (
          <JobsBrowser className="flex flex-col gap-4" />
        ) : (
          <CvMatchesCard delay={0} />
        )}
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
