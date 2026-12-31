"use client";

import { useTranslations } from "next-intl";
import { CheckCircleIcon, CrownIcon, MagicWandIcon, SpinnerGapIcon } from "@phosphor-icons/react";
import { AnimatedNumber } from "@/components/charts/AnimatedNumber";
import { EditRow, FindingRow, TermPicker } from "@/components/ATSScoreCard";
import { Badge } from "@/components/ui/badge";
import { atsReport } from "@/lib/ats/score";
import { applyReviewFixes, canApply, isApplied } from "@/lib/review-fixes";
import { cn } from "@/lib/utils";

const SMALL_BTN = "dashboard-secondary-btn dashboard-secondary-btn-sm";
const PRIMARY_BTN = "dashboard-primary-btn dashboard-primary-btn-sm";

function Step({ title, hint, action, children }) {
  return (
    <section className="dashboard-card-pad flex flex-col gap-3 border-t border-[var(--landing-line)]">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          {hint && <p className="mt-1 text-xs leading-5 text-muted-foreground">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function DoneLine({ children }) {
  return (
    <p className="dashboard-card-pad flex items-center gap-2 border-t border-[var(--landing-line)] text-sm font-medium text-foreground">
      <CheckCircleIcon size={18} weight="fill" className="shrink-0 text-[var(--landing-success)]" aria-hidden="true" />
      {children}
    </p>
  );
}

/**
 * The top of the tailor result: what the score means, then everything still
 * worth doing, each finished right here. Ends by pointing at the download.
 */
export default function FinishCvCard({
  cv,
  jobData,
  report,
  preScore,
  keywordsAdded = 0,
  // The query for /api/ats-fixes: line edits prepared when the result opened.
  edits,
  locked = false,
  onUnlock,
  onFixes,
  onField,
  onJump,
  terms,
  onAddTerms,
  onDeclineTerms,
  download,
}) {
  const t = useTranslations("tailor.finish");
  const tAts = useTranslations("tailor.ats");
  const tPage = useTranslations("tailor.tailorPage.result");
  if (!report) return null;

  // Two jobs with the same dates may be right, so that one is not a to-do.
  const missing = report.findings.filter((f) => f.severity !== "tip" && f.code !== "REPEATED_DATES");
  const rows = (edits.data ?? [])
    .map((edit) => ({ edit, applied: isApplied(cv, edit), open: canApply(cv, edit) }))
    .filter((row) => row.applied || row.open);
  const open = rows.filter((row) => row.open).map((row) => row.edit);
  const scoreAfter = open.length ? atsReport(applyReviewFixes(cv, open), jobData).score : 0;
  const waiting = !locked && (edits.isLoading || edits.isError);
  const finished = !missing.length && !open.length && !terms.length && !waiting;
  const hasPre = typeof preScore === "number";
  const gained = hasPre && report.score > preScore;

  return (
    <section aria-labelledby="finish-cv-title" className={cn("dashboard-card rounded-lg", gained && "peak-glow")}>
      <div className="dashboard-card-pad flex flex-col gap-2">
        <h2 id="finish-cv-title" className="text-sm font-medium text-muted-foreground">
          {tPage("peakLabel")}
        </h2>
        {/* The digits roll, so screen readers get the settled number instead. */}
        <p className="sr-only" aria-live="polite">
          {report.score} {tAts("outOf100")}
        </p>
        <p className="flex items-baseline gap-2" aria-hidden="true">
          <AnimatedNumber
            from={hasPre ? preScore : undefined}
            value={report.score}
            className={cn("font-outfit text-3xl font-bold tabular-nums text-foreground", gained && "text-[var(--landing-success)]")}
          />
          <span className="text-sm text-muted-foreground">{tAts("outOf100")}</span>
        </p>
        <p className="text-sm leading-6 text-foreground">
          {hasPre && `${t("original", { score: preScore })} `}
          {keywordsAdded > 0 && tPage("peakKeywords", { count: keywordsAdded })}
        </p>
        <p className="text-xs leading-5 text-muted-foreground">{t("meaning")}</p>
      </div>

      {missing.length > 0 && (
        <Step title={t("missing.title", { count: missing.length })} hint={t("missing.hint")}>
          <ul className="space-y-2">
            {missing.map((finding) => (
              <FindingRow key={`${finding.code}-${finding.path}`} finding={finding} cv={cv} onField={onField} onEdit={onJump} />
            ))}
          </ul>
        </Step>
      )}

      {locked ? (
        <Step
          title={t("edits.title")}
          hint={t("edits.locked")}
          action={
            <button type="button" className={cn(SMALL_BTN, "shrink-0")} onClick={onUnlock}>
              <CrownIcon size={16} aria-hidden="true" />
              {t("edits.unlock")}
            </button>
          }
        />
      ) : edits.isLoading ? (
        <Step title={t("edits.title")}>
          <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            <SpinnerGapIcon size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
            {t("edits.preparing")}
          </p>
        </Step>
      ) : edits.isError ? (
        <Step
          title={t("edits.title")}
          hint={t("edits.error")}
          action={
            <button type="button" className={cn(SMALL_BTN, "shrink-0")} disabled={edits.isFetching} onClick={() => edits.refetch()}>
              {t("edits.retry")}
            </button>
          }
        />
      ) : (
        rows.length > 0 && (
          <Step
            title={t("edits.title")}
            hint={open.length ? (scoreAfter > report.score ? t("edits.takesTo", { score: scoreAfter }) : t("edits.hint")) : t("edits.done")}
            action={
              open.length > 0 && (
                <button type="button" className={cn(PRIMARY_BTN, "w-full shrink-0 sm:w-auto")} onClick={() => onFixes(open)}>
                  <MagicWandIcon size={16} aria-hidden="true" />
                  {tAts("review.applyAll", { count: open.length })}
                </button>
              )
            }
          >
            <ul className="space-y-2">
              {rows.map(({ edit }) => (
                <EditRow key={edit.original} edit={edit} cv={cv} onFixes={onFixes}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-muted-foreground">{t("adds")}</span>
                    {edit.terms.map((term) => (
                      <Badge key={term} variant="secondary" className="font-normal">
                        {term}
                      </Badge>
                    ))}
                  </div>
                </EditRow>
              ))}
            </ul>
          </Step>
        )
      )}

      {terms.length > 0 && (
        <Step title={t("terms.title")} hint={t("terms.hint")}>
          <TermPicker terms={terms} onAdd={onAddTerms}>
            <button type="button" className={SMALL_BTN} onClick={() => onDeclineTerms(terms)}>
              {t("terms.none")}
            </button>
          </TermPicker>
        </Step>
      )}

      {finished && (
        <>
          <DoneLine>{t("done")}</DoneLine>
          <div className="dashboard-card-pad pt-0">{download}</div>
        </>
      )}
    </section>
  );
}
