"use client";

// Shared step rail for the free tools. One pattern across every tool so the
// product feels like one thing: a small numbered dot with its label beside
// it, joined by short rules. Active uses the brand accent, completed turns
// green with a check. Clicking a completed step goes back (undo). Future steps
// stay inert. On phones only the active label shows, so the rail fits.

import { Fragment } from "react";
import { CheckIcon } from "@phosphor-icons/react";

export default function ToolStepper({ steps, current, onStepSelect }) {
  return (
    <nav aria-label="Tool steps" className="w-full">
      <ol className="flex items-center justify-center gap-3">
        {steps.map((label, index) => {
          const n = index + 1;
          const state =
            n < current ? "done" : n === current ? "active" : "todo";
          const clickable = state === "done" && typeof onStepSelect === "function";

          return (
            <Fragment key={label}>
              {index > 0 ? (
                <li
                  aria-hidden="true"
                  className={`h-px w-6 sm:w-10 ${
                    state === "todo" ? "bg-[var(--landing-line)]" : "bg-[var(--landing-success)]"
                  }`}
                />
              ) : null}
              <li>
                <button
                  type="button"
                  disabled={!clickable}
                  onClick={() => onStepSelect?.(n)}
                  aria-current={state === "active" ? "step" : undefined}
                  className={`flex items-center gap-2 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--landing-accent)] focus-visible:ring-offset-2 ${
                    clickable ? "cursor-pointer hover:opacity-80" : "cursor-default"
                  }`}
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-outfit text-xs font-extrabold ${
                      state === "active"
                        ? "bg-[var(--landing-accent)] text-[var(--landing-on-primary)]"
                        : state === "done"
                          ? "bg-[var(--landing-success)] text-[var(--landing-on-primary)]"
                          : "border border-[var(--landing-line)] text-[var(--landing-ink-soft)]"
                    }`}
                  >
                    {state === "done" ? (
                      <CheckIcon size={12} weight="bold" aria-hidden="true" />
                    ) : (
                      n
                    )}
                  </span>
                  <span
                    className={`font-outfit text-sm ${
                      state === "active"
                        ? "font-extrabold text-[var(--landing-ink)]"
                        : "sr-only font-semibold text-[var(--landing-ink-soft)] sm:not-sr-only"
                    }`}
                  >
                    {label}
                  </span>
                </button>
              </li>
            </Fragment>
          );
        })}
      </ol>
    </nav>
  );
}

/** Labels shared by the CV + job free tools. */
export const CV_JOB_STEPS = ["Upload resume", "Add job", "View results"];

/** Labels shared by the CV-only free tools. */
export const CV_ONLY_STEPS = ["Upload resume", "View results"];

/** Labels shared by the job-only free tools. */
export const JOB_ONLY_STEPS = ["Add job", "View results"];

/** Resume keywords generator: title list first, then CV check. */
export const KEYWORDS_STEPS = ["Pick a title", "Upload resume", "View results"];
