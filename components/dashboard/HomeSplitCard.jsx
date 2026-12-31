"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { ArrowRightIcon } from "@phosphor-icons/react";
import { ENTER } from "@/lib/motion";
import { cn } from "@/lib/utils";

// Home's one card shape: content on the left, a tinted panel on the right, and
// the same column width all the way down, so the dividing lines meet.
export const SPLIT_GRID = "lg:grid-cols-[minmax(0,1fr)_22rem]";

export function HomeCard({ children, className, delay = 0, ...props }) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.section
      initial={reduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...ENTER, delay }}
      className={cn("dashboard-card overflow-hidden rounded-plate", className)}
      {...props}
    >
      {children}
    </motion.section>
  );
}

export function HomeSplitCard({ children, aside, className, ...props }) {
  return (
    <HomeCard className={cn("grid", SPLIT_GRID, className)} {...props}>
      <div className="flex min-w-0 flex-col p-5 sm:p-8 lg:p-10">{children}</div>
      <div className="flex min-w-0 flex-col border-t border-line bg-surface-2 p-5 sm:p-8 lg:border-s lg:border-t-0">
        {aside}
      </div>
    </HomeCard>
  );
}

/** `small` is for the tinted panel, which comes second to the card's own title. */
export function HomeCardHeader({ title, description, href, linkLabel, action, small = false }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="min-w-0 font-outfit">
          <span
            className={cn("font-semibold text-balance text-ink-0", small ? "text-base" : "text-2xl tracking-[-0.01em]")}
          >
            {title}
          </span>
        </h2>
        {action}
        {!action && href && (
          <Link
            href={href}
            className="tap-target inline-flex shrink-0 items-center gap-1 text-app-caption font-medium text-ink-2 transition-colors hover:text-ink-0"
          >
            {linkLabel}
            <ArrowRightIcon size={12} className="rtl:-scale-x-100" aria-hidden="true" />
          </Link>
        )}
      </div>
      {description && (
        <p className={cn("text-pretty text-ink-2", small ? "mt-1 text-app-caption" : "mt-2 text-app-body leading-6")}>
          {description}
        </p>
      )}
    </div>
  );
}
