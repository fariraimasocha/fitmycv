"use client";

import { usePathname } from "next/navigation";
import { LazyMotion, domAnimation } from "motion/react";
import { SidebarProvider, SidebarInset, SidebarTrigger } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import Link from "next/link";
import { ArrowLeftIcon } from "@phosphor-icons/react";
import { TOPBAR_ACTIONS_ID } from "@/components/dashboard/DashboardPageHeader";
import { AppSidebar, getDashboardTitleKey } from "@/components/app-sidebar";
import ThemeToggle from "@/components/ThemeToggle";
import OnboardingGuard from "@/components/OnboardingGuard";
import { useTranslations } from "next-intl";
import { useBreadcrumbStore } from "@/stores/breadcrumb-store";

// Detail pages read "Parent > item", with the item title from the breadcrumb store.
const DETAIL_PARENTS = [
  { base: "/dashboard/tailored", label: "tailored", fallback: "detail" },
  { base: "/dashboard/applications", label: "applications", fallback: "detail" },
  { base: "/dashboard/company-research", label: "companyResearch", fallback: "brief" },
  { base: "/dashboard/agent", label: "agent", fallback: "thread" },
];

function DashboardBreadcrumb() {
  const t = useTranslations("dashboard.shell");
  const pathname = usePathname();
  const detailLabel = useBreadcrumbStore((s) => s.detailLabel);
  const parent = DETAIL_PARENTS.find((p) => pathname.startsWith(`${p.base}/`));

  // Teal-style app bar: a back button and the item name on detail pages, the
  // page name everywhere else. The page body no longer repeats it.
  if (parent) {
    return (
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <Link
          href={parent.base}
          aria-label={t("backTo", { page: t(`pages.${parent.label}`) })}
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-control border border-line text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink-0"
        >
          <ArrowLeftIcon size={16} aria-hidden="true" className="rtl:-scale-x-100" />
        </Link>
        <p className="min-w-0 flex-1 truncate pl-1 text-app-label text-ink-0">
          {detailLabel || t(`fallback.${parent.fallback}`)}
        </p>
      </div>
    );
  }

  const titleKey = getDashboardTitleKey(pathname);
  const label = titleKey ? t(`pages.${titleKey}`) : t("dashboard");
  return (
    <p className="min-w-0 flex-1 truncate pl-1 text-app-label text-ink-0">{label}</p>
  );
}

// The session provider lives once, in app/layout.js. Mounting a second one here
// broke it: next-auth keeps session state in a module-level singleton, so a
// provider that mounts when one is already populated hits the "!event" early
// return in _getSession and never calls its own setSession. On a client-side
// nav from the landing page this left useSession() undefined until a hard
// reload, and unmounting it wiped the root provider's state on the way out.
export default function DashboardShell({ children }) {
  const pathname = usePathname();
  const isOnboarding = pathname === "/dashboard/onboarding";

  if (isOnboarding) {
    return (
      <OnboardingGuard>
        <div className="dashboard-shell min-h-screen bg-surface-0 text-ink-0">{children}</div>
      </OnboardingGuard>
    );
  }

  return (
    <OnboardingGuard>
      <TooltipProvider>
        <SidebarProvider className="dashboard-shell">
          <AppSidebar />
          <SidebarInset className="min-w-0 overflow-x-clip">
            <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b border-line bg-surface-0 px-2 sm:px-4">
              <SidebarTrigger className="shrink-0" />
              <span className="h-5 w-px shrink-0 bg-line" aria-hidden />
              <DashboardBreadcrumb />
              <ThemeToggle size="sm" chrome="dashboard" />
              <div id={TOPBAR_ACTIONS_ID} className="hidden shrink-0 items-center gap-2 sm:flex" />
            </header>
            <main className="min-w-0 flex-1 overflow-x-clip bg-surface-0">
              {/* Lets pages use the smaller m.* components from motion/react-m. */}
              <LazyMotion features={domAnimation}>{children}</LazyMotion>
            </main>
          </SidebarInset>
        </SidebarProvider>
      </TooltipProvider>
    </OnboardingGuard>
  );
}
