"use client";

// Outer shell for every free tool. Puts the stepper above the working area
// and keeps one spacing pattern across pages. No card: the steps sit on the
// page itself. Children render the active step only.

import ToolStepper from "@/components/tools/ToolStepper";

export default function ToolShell({
  steps,
  current,
  onStepSelect,
  children,
  className = "",
}) {
  // Surfaces inside read --landing-paper, so it is pointed at the card colour
  // to keep the dropzone, textarea and result cards lifted off the page.
  return (
    <div className={className} style={{ "--landing-paper": "var(--landing-surface)" }}>
      {steps?.length ? (
        <div className="mb-9">
          <ToolStepper
            steps={steps}
            current={current}
            onStepSelect={onStepSelect}
          />
        </div>
      ) : null}
      {children}
    </div>
  );
}

/** Primary continue / submit row under a step. */
export function ToolStepActions({ children, hint }) {
  return (
    <div className="mt-8 flex flex-col items-center gap-3">
      {children}
      {hint ? (
        <p className="text-center text-xs font-semibold text-[var(--landing-ink-soft)]">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** Quiet back link under a step, for taking a decision back. */
export function ToolStepBack({ label = "Back", onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="font-outfit text-xs font-extrabold text-[var(--landing-ink-soft)] underline underline-offset-4 transition-colors hover:text-[var(--landing-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--landing-accent)] focus-visible:ring-offset-2"
    >
      {label}
    </button>
  );
}
