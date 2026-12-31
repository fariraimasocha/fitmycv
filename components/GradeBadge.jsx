import { useTranslations } from "next-intl";
import { CaretRightIcon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";

export function gradeChipClass(grade) {
  if (!grade || grade === "N/A") {
    return "border border-[var(--landing-line)] bg-[var(--landing-paper-soft)] text-[var(--landing-ink-soft)]";
  }
  // Each grade gets its own fill, not just its own ink. B and C previously
  // shared a background and were told apart only by how grey the letter was,
  // which does not survive being read at chip size.
  const letter = String(grade).charAt(0);
  if (letter === "A") {
    return "border border-[var(--dash-ink)] bg-[var(--dash-surface)] text-[var(--landing-success)]";
  }
  if (letter === "B") {
    return "border border-[var(--landing-line)] bg-[var(--landing-primary-soft)] text-[var(--landing-ink)]";
  }
  if (letter === "C") {
    return "border border-[var(--landing-line)] bg-[var(--landing-paper-soft)] text-[var(--landing-ink-soft)]";
  }
  return "border border-[var(--dash-accent)] bg-[var(--dash-surface)] text-[var(--landing-accent)]";
}

export function GradeBadge({ grade, className, size = "sm" }) {
  if (!grade) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full font-semibold",
        size === "md" ? "px-3 py-1 text-sm" : "px-3 py-1 text-xs",
        gradeChipClass(grade),
        className
      )}
    >
      {grade}
    </span>
  );
}

/** The score in the job bar. A real button, with a caret, because it opens the ATS tab. */
export function AtsScoreChip({ score, className, onClick }) {
  const t = useTranslations("tailor.atsChip");
  const scored = typeof score === "number";
  const label = scored ? t("score", { score }) : t("none");
  // The full sentence for a pointer that rests on it and for screen readers.
  const open = scored ? t("open", { score }) : undefined;
  return (
    <button
      type="button"
      onClick={onClick}
      title={open}
      aria-label={open}
      className={cn("dashboard-secondary-btn dashboard-secondary-btn-sm gap-1 tabular-nums", className)}
    >
      {label}
      <CaretRightIcon size={14} weight="bold" className="shrink-0 rtl:-scale-x-100" aria-hidden="true" />
    </button>
  );
}
