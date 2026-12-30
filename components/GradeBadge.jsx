import { useTranslations } from "next-intl";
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

export function AtsScoreChip({ score, preScore, loading, className, onClick }) {
  const t = useTranslations("tailor.atsChip");
  const label = loading
    ? t("loading")
    : typeof score === "number"
      ? typeof preScore === "number" && score !== preScore
        ? t("scoreFrom", { preScore, score })
        : t("score", { score })
      : t("none");
  const Comp = onClick ? "button" : "span";
  return (
    <Comp
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-full border border-[var(--landing-line)] bg-[var(--landing-paper-soft)] px-3 py-1 text-xs font-semibold tabular-nums text-[var(--landing-ink)]",
        onClick && "min-h-control-sm transition-colors hover:border-[var(--landing-ink)] sm:min-h-0",
        className
      )}
    >
      {label}
    </Comp>
  );
}
