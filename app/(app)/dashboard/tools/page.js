"use client";

import { useTranslations } from "next-intl";
import {
  ReadCvLogoIcon,
  PenIcon,
  StackIcon,
  RobotIcon,
  MagnifyingGlassIcon,
  LightningIcon,
  KanbanIcon,
  BinocularsIcon,
} from "@phosphor-icons/react";
import {
  DashboardPageHeader,
  DashboardPageShell,
  DashboardTile,
  DashboardTileGrid,
} from "@/components/dashboard";

// Story bank and Compare offers are left out because nobody used them. Their
// pages still work, and the applications board still links to them.
// Every other tool is in one grid, so the sidebar can stay short. Labels reuse the
// sidebar item keys so a tool has one name everywhere; the one line under each
// label comes from dashboard.tools.descriptions.
const SECTIONS = [
  {
    key: "cv",
    items: [
      { key: "resume", href: "/dashboard/resume", icon: ReadCvLogoIcon },
      { key: "tailor", href: "/dashboard/tailor", icon: PenIcon, tone: "accent" },
      { key: "tailored", href: "/dashboard/tailored", icon: StackIcon },
      { key: "agent", href: "/dashboard/agent", icon: RobotIcon },
    ],
  },
  {
    key: "jobs",
    items: [
      { key: "findJobs", href: "/dashboard/jobs", icon: MagnifyingGlassIcon },
      { key: "autopilot", href: "/dashboard/autopilot", icon: LightningIcon },
      { key: "applications", href: "/dashboard/applications", icon: KanbanIcon },
      { key: "companyResearch", href: "/dashboard/company-research", icon: BinocularsIcon },
    ],
  },
];

export default function ToolsPage() {
  const t = useTranslations("dashboard.sidebar");
  const tTools = useTranslations("dashboard.tools");

  return (
    <DashboardPageShell>
      <DashboardPageHeader title={tTools("title")} description={tTools("description")} />
      <div className="flex flex-col gap-8">
        {SECTIONS.map((section) => (
          <section key={section.key} className="flex flex-col gap-3">
            <div className="flex items-center gap-3">
              <h2>
                <span className="text-app-eyebrow font-medium text-ink-3">
                  {t(`groups.${section.key}`)}
                </span>
              </h2>
              <span aria-hidden="true" className="h-px flex-1 bg-line" />
            </div>
            <DashboardTileGrid>
              {section.items.map((item) => (
                <DashboardTile
                  key={item.key}
                  href={item.href}
                  icon={item.icon}
                  tone={item.tone}
                  label={t(`items.${item.key}`)}
                  description={tTools(`descriptions.${item.key}`)}
                />
              ))}
            </DashboardTileGrid>
          </section>
        ))}
      </div>
    </DashboardPageShell>
  );
}
