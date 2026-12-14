"use client";

import { cn } from "@/lib/utils";
import { DashboardPanel } from "./DashboardPanel";
import { AnimatedNumber } from "@/components/charts/AnimatedNumber";

/**
 * A row of small facts with an icon each, split by hairlines. Used under a
 * page header to say where things stand before the main content starts.
 *
 * items: [{ icon, label, value, tone?: "accent" | "success" }]
 * `columns` controls the lg breakpoint; the strip is 2-up on mobile.
 */
export function DashboardStatStrip({ items, columns = items.length, className, delay = 0.05 }) {
  const lgCols =
    {
      2: "lg:grid-cols-2",
      3: "lg:grid-cols-3",
      4: "lg:grid-cols-4",
      5: "lg:grid-cols-5",
      6: "lg:grid-cols-6",
    }[columns] ?? "lg:grid-cols-4";

  return (
    <DashboardPanel pad={false} className={className} delay={delay}>
      <dl
        className={cn(
          // Phones: a rule above each row after the first. divide-y put one
          // above the top-right cell too, so the lines did not meet.
          "grid grid-cols-2 border-line divide-line max-sm:[&>*:nth-child(n+3)]:border-t sm:grid-cols-3 sm:divide-x",
          lgCols,
        )}
      >
        {items.map((item) => (
          <div key={item.label} className="flex items-center gap-3 px-4 py-3 sm:px-4">
            {item.icon && (
              <span
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-control",
                  item.tone === "accent" && "bg-dash-accent/15 text-dash-accent",
                  item.tone === "success" && "bg-[var(--dash-success-soft)] text-[var(--dash-success)]",
                  !item.tone && "bg-surface-2 text-ink-2",
                )}
              >
                <item.icon size={16} aria-hidden="true" />
              </span>
            )}
            <div className="min-w-0">
              <dt className="text-app-caption text-ink-3">{item.label}</dt>
              <dd className="truncate text-app-label font-semibold tabular-nums text-ink-0">
                {/* Numbers count to their new value, so a move to Interview
                    or Offer visibly lands. Text values (rates, "n/a") stay as is. */}
                {typeof item.value === "number" ? <AnimatedNumber value={item.value} /> : item.value}
              </dd>
            </div>
          </div>
        ))}
      </dl>
    </DashboardPanel>
  );
}
