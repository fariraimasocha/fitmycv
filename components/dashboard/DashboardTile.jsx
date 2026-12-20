"use client";

import Link from "next/link";
import { ArrowUpRightIcon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

// A tool launcher. Left aligned and informative, with the label and one line
// of what it does, so the grid reads as a directory rather than a wall of
// identical boxes. Tones map to existing soft tokens so the palette stays ours.
const TONES = {
  neutral: "bg-surface-2 text-ink-1 group-hover:text-dash-accent",
  accent: "bg-dash-accent/15 text-dash-accent",
  success: "bg-[var(--dash-success-soft)] text-[var(--dash-success)]",
};

export function DashboardTile({ href, onClick, icon: Icon, label, description, tone = "neutral", className }) {
  const body = (
    <>
      <span className="flex w-full items-start justify-between gap-3">
        <span
          className={cn(
            "flex size-9 items-center justify-center rounded-control transition-colors",
            TONES[tone] ?? TONES.neutral,
          )}
        >
          <Icon size={18} aria-hidden="true" />
        </span>
        <ArrowUpRightIcon
          size={14}
          aria-hidden="true"
          className="mt-1 shrink-0 text-ink-3 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
        />
      </span>
      <span className="flex min-w-0 flex-col gap-1">
        <span className="text-app-label font-semibold text-ink-0">{label}</span>
        {description && (
          <span className="text-app-caption leading-5 text-ink-3">{description}</span>
        )}
      </span>
    </>
  );
  const cls = cn(
    "group flex min-h-28 flex-col justify-between gap-6 rounded-plate border border-line bg-surface-1 p-4 text-start transition-colors hover:border-line-strong hover:bg-surface-2/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dash-accent/40",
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
  return <div className={cn("grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3", className)}>{children}</div>;
}
