"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";

// Teal's launcher tile: a hairline card with a tinted round icon over a short
// label. Use a row of them for the "start something" choices on a page, not
// for content. Tones map to existing soft tokens so the palette stays ours.
const TONES = {
  neutral: "bg-surface-2 text-ink-2",
  accent: "bg-dash-accent/15 text-dash-accent",
  success: "bg-[var(--dash-success-soft)] text-[var(--dash-success)]",
};

export function DashboardTile({ href, onClick, icon: Icon, label, description, tone = "neutral", className }) {
  const body = (
    <>
      <span className={cn("flex size-12 items-center justify-center rounded-full", TONES[tone] ?? TONES.neutral)}>
        <Icon size={24} aria-hidden="true" />
      </span>
      <span className="text-app-label font-medium text-ink-0">{label}</span>
      {description && <span className="-mt-2 text-app-caption text-ink-3">{description}</span>}
    </>
  );
  const cls = cn(
    "dashboard-card flex min-h-40 flex-col items-center justify-center gap-4 rounded-plate p-4 text-center transition-colors hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dash-accent/40",
    className,
  );
  if (href) {
    return (
      <Link href={href} className={cls}>
        {body}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} className={cls}>
      {body}
    </button>
  );
}

export function DashboardTileGrid({ children, className }) {
  return <div className={cn("grid grid-cols-2 gap-3 lg:grid-cols-4", className)}>{children}</div>;
}
