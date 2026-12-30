"use client";

import { useTranslations } from "next-intl";
import {
  ArrowRightIcon,
  CheckCircleIcon,
  CrownIcon,
  MagicWandIcon,
  SparkleIcon,
  SpinnerGapIcon,
  ArrowCounterClockwiseIcon,
} from "@phosphor-icons/react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { AnimatedNumber } from "@/components/charts/AnimatedNumber";
import { CATEGORIES } from "@/lib/ats/rules";
import { canApply, isApplied, reverseFix } from "@/lib/review-fixes";
import { pointsAvailable } from "@/lib/ats/score";
import { cn } from "@/lib/utils";

// Ported from Reactive Resume's ATS report (report-view, score-header,
// finding-row, jd-coverage) and AI review card, on FitMyCV's colors.

const LINE = "border-[var(--landing-line)]";
const CARD = cn("rounded-md border bg-[var(--landing-surface)]", LINE);

function scoreTone(score) {
  if (score >= 80) return { text: "text-[var(--landing-success)]", bar: "bg-[var(--landing-success)]" };
  if (score >= 60) return { text: "text-[var(--dash-muted)]", bar: "bg-[var(--dash-muted)]" };
  return { text: "text-[var(--landing-accent)]", bar: "bg-[var(--landing-accent)]" };
}

// Labels live in messages under tailor.ats.severity.<key>.
const SEVERITY = {
  blocker: { dot: "bg-[var(--landing-accent)]" },
  warning: { dot: "bg-[var(--dash-accent)]" },
  tip: { dot: "bg-[var(--dash-muted)]" },
};

export const SEVERITY_ORDER = ["blocker", "warning", "tip"];

const IMPACT = {
  high: { dot: "bg-[var(--landing-accent)]" },
  medium: { dot: "bg-[var(--dash-muted)]" },
  low: { dot: "bg-[var(--landing-success)]" },
};

// Finding copy comes from lib/ats/rules in English. Known codes have a
// translation; anything new falls back to the rule's own text.
function findingText(t, finding, field) {
  const key = `findings.${finding.code}.${field}`;
  return t.has(key) ? t(key) : finding[field];
}

function categoryText(t, key, field, fallback) {
  const path = `categories.${key}.${field}`;
  return t.has(path) ? t(path) : fallback;
}

export function SeverityCount({ severity, count }) {
  const t = useTranslations("tailor.ats");
  const { dot } = SEVERITY[severity];
  return (
    <span className="inline-flex items-center gap-2 text-xs text-muted-foreground">
      <span className={cn("size-2 shrink-0 rounded-full", dot)} aria-hidden="true" />
      {t(`severity.${severity}.count`, { count })}
    </span>
  );
}

/** One finding. With `onJump`, a button under it takes the user to the field. */
export function FindingRow({ finding, location, onJump }) {
  const t = useTranslations("tailor.ats");
  const severity = SEVERITY[finding.severity];
  return (
    <li className={cn("space-y-2 p-3", CARD)}>
      <div className="flex items-start gap-2">
        <span className={cn("mt-2 size-2 shrink-0 rounded-full", severity.dot)} aria-hidden="true" />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-sm leading-snug font-medium">{findingText(t, finding, "title")}</p>
          <p className="text-xs leading-normal text-muted-foreground">{findingText(t, finding, "action")}</p>
        </div>
        <Badge variant="secondary" className="shrink-0">
          {t(`severity.${finding.severity}.label`)}
        </Badge>
      </div>
      {finding.value && (
        <code className="block min-w-0 truncate rounded bg-[var(--landing-paper-strong)] px-2 py-1 font-mono text-xs text-muted-foreground">
          {finding.value}
        </code>
      )}
      {location && onJump && (
        <Button type="button" size="sm" variant="ghost" className="gap-2 text-xs" onClick={onJump}>
          {location}
          <ArrowRightIcon />
        </Button>
      )}
    </li>
  );
}

function NothingHere({ children }) {
  return (
    <div className={cn("flex items-center gap-2 rounded-md border border-dashed p-3", LINE)}>
      <CheckCircleIcon className="size-4 shrink-0 text-[var(--landing-success)]" />
      <span className="text-xs leading-normal text-muted-foreground">{children}</span>
    </div>
  );
}

/**
 * Every part of the number, so a user can redo the sum. With `preParts` (the
 * same parts scored on the CV before tailoring) each row also shows where it
 * started.
 */
function ScoreParts({ parts, preParts = [] }) {
  const t = useTranslations("tailor.ats.parts");
  const before = new Map(preParts.map((part) => [part.key, part.score]));
  const room = pointsAvailable(parts);
  return (
    <div className={cn("space-y-3 p-3", CARD)}>
      <p className="text-sm leading-none font-semibold text-foreground">{t("title")}</p>
      <ul className="space-y-3">
        {parts.map(({ key, score, weight }) => {
          const tone = scoreTone(score);
          return (
            <li key={key} className="space-y-1">
              <div className="flex items-baseline gap-2 text-xs">
                <span className="min-w-0 flex-1 font-medium text-foreground">{t(key)}</span>
                <span className="shrink-0 text-muted-foreground">{t("weight", { weight })}</span>
                {before.has(key) && before.get(key) !== score && (
                  <span className="shrink-0 text-muted-foreground tabular-nums">{t("was", { score: before.get(key) })}</span>
                )}
                <span className={cn("w-8 shrink-0 text-end font-semibold tabular-nums", tone.text)}>{score}</span>
              </div>
              <div className="h-1 overflow-hidden rounded-full bg-[var(--landing-paper-strong)]" aria-hidden="true">
                <div className={cn("h-full rounded-full", tone.bar)} style={{ width: `${score}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
      {room.length > 0 && (
        <div className={cn("space-y-2 border-t pt-3", LINE)}>
          <p className="text-xs font-medium text-foreground">{t("roomTitle")}</p>
          <ul className="space-y-1">
            {room.map(({ key, points }) => (
              <li key={key} className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
                <span className="min-w-0">{t(key)}</span>
                <span className="shrink-0 font-medium tabular-nums text-foreground">{t("roomPoints", { points })}</span>
              </li>
            ))}
          </ul>
          <p className="text-xs leading-normal text-muted-foreground">{t("roomNote")}</p>
        </div>
      )}
    </div>
  );
}

function ScoreHeader({ report, preScore, checking = false, fixGain = 0 }) {
  const t = useTranslations("tailor.ats");
  const tone = scoreTone(report.score);
  const capCode = report.cappedBy?.[0];
  const capFinding = capCode && report.findings.find((f) => f.code === capCode);
  const capTitle = capFinding?.title && findingText(t, capFinding, "title");
  const delta = typeof preScore === "number" ? report.score - preScore : 0;

  return (
    <div className={cn("space-y-3 p-3", CARD)}>
      <div className="flex items-baseline gap-2">
        <AnimatedNumber value={report.score} className={cn("text-2xl leading-none font-bold tabular-nums", tone.text)} />
        <span className="text-sm text-muted-foreground">{t("outOf100")}</span>
        {checking ? (
          <span className="ms-auto text-xs text-muted-foreground" aria-live="polite">
            {t("checking")}
          </span>
        ) : fixGain > 0 ? (
          // The last applied fix raised the score: name the win, then let the
          // number above count up to it.
          <Badge
            key={report.score}
            variant="secondary"
            className="landing-rise ms-auto bg-[var(--dash-surface)] text-[var(--landing-success)]"
            aria-live="polite"
          >
            {t("fixGain", { delta: fixGain })}
          </Badge>
        ) : (
          delta !== 0 && (
            <Badge
              variant="secondary"
              className={cn("ms-auto bg-[var(--dash-surface)]", delta > 0 && "text-[var(--landing-success)]")}
            >
              {t(delta > 0 ? "upFrom" : "downFrom", { delta: Math.abs(delta), preScore })}
            </Badge>
          )
        )}
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-[var(--landing-paper-strong)]">
        <div
          className={cn("h-full origin-left rounded-full transition-transform duration-500 ease-out motion-reduce:transition-none rtl:origin-right", tone.bar)}
          style={{ transform: `scaleX(${report.score / 100})` }}
        />
      </div>
      {report.score < 80 && <p className="text-xs font-medium text-foreground">{t("aimFor")}</p>}
      {capTitle && (
        <p className="rounded-md bg-[var(--landing-paper-soft)] p-2 text-xs leading-normal text-muted-foreground">
          {t("capped", { title: capTitle })}
        </p>
      )}
    </div>
  );
}

function CategorySection({ category, findings }) {
  const t = useTranslations("tailor.ats");
  const tone = scoreTone(category.score);
  return (
    <AccordionItem value={category.key} className={LINE}>
      <AccordionTrigger className="hover:no-underline">
        <span className="flex min-w-0 flex-1 items-center gap-2 pe-2">
          <span className="min-w-0 truncate">{categoryText(t, category.key, "label", category.label)}</span>
          <Badge variant="secondary" className="shrink-0 tabular-nums">
            <span className={tone.text}>{category.score}</span>
          </Badge>
          {findings.length > 0 && (
            <span className="shrink-0 text-xs font-normal text-muted-foreground">{t("toFix", { count: findings.length })}</span>
          )}
        </span>
      </AccordionTrigger>
      <AccordionContent className="space-y-3">
        <p className="text-xs leading-normal text-muted-foreground">
          {categoryText(t, category.key, "description", CATEGORIES[category.key]?.description)}
          {typeof category.totalChecks === "number" &&
            ` ${t("checksPassedSentence", { passed: category.passedChecks, total: category.totalChecks })}`}
        </p>
        {findings.length === 0 ? (
          <NothingHere>{t("nothingToFix")}</NothingHere>
        ) : (
          <ul className="space-y-2">
            {findings.map((finding) => (
              <FindingRow key={`${finding.code}-${finding.path}`} finding={finding} />
            ))}
          </ul>
        )}
      </AccordionContent>
    </AccordionItem>
  );
}

/** Writing tips behind the bullet quality part of the score. */
function WritingSection({ tips }) {
  const t = useTranslations("tailor.ats");
  return (
    <AccordionItem value="content" className={LINE}>
      <AccordionTrigger className="hover:no-underline">
        <span className="flex min-w-0 flex-1 items-center gap-2 pe-2">
          <span className="min-w-0 truncate">{categoryText(t, "content", "label", CATEGORIES.content.label)}</span>
        </span>
      </AccordionTrigger>
      <AccordionContent className="space-y-3">
        <p className="text-xs leading-normal text-muted-foreground">{categoryText(t, "content", "description", CATEGORIES.content.description)}</p>
        {tips.length === 0 ? (
          <NothingHere>{t("nothingToSuggest")}</NothingHere>
        ) : (
          <ul className="space-y-2">
            {tips.map((tip) => (
              <FindingRow key={`${tip.code}-${tip.path}`} finding={tip} />
            ))}
          </ul>
        )}
      </AccordionContent>
    </AccordionItem>
  );
}

// The skill list and the keyword list overlap: "Tableau" and "tableau".
const uniqueTerms = (terms) => [...new Map(terms.map((term) => [term.toLowerCase(), term]).reverse()).values()].reverse();

function JdCoverage({ coverage }) {
  const t = useTranslations("tailor.ats");
  if (coverage.total === 0) {
    return (
      <p className={cn("rounded-md border border-dashed p-3 text-xs leading-normal text-muted-foreground", LINE)}>
        {t("coverage.empty")}
      </p>
    );
  }

  const missing = uniqueTerms([...coverage.skillsMissing, ...coverage.missing]);
  const matched = uniqueTerms([...coverage.skillsMatched, ...coverage.matched]);

  return (
    <div className={cn("space-y-3 p-3", CARD)}>
      <div className="space-y-1">
        <p className="text-sm leading-none font-semibold text-foreground">
          {t("coverage.found", { matched: coverage.matchedCount, total: coverage.total })}
        </p>
        <p className="text-xs leading-normal text-muted-foreground">
          {t("coverage.note")}
        </p>
      </div>
      {missing.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground">{t("coverage.missing")}</p>
          <div className="flex flex-wrap gap-2">
            {missing.map((term) => (
              <Badge key={term} variant="outline" className="font-normal">
                {term}
              </Badge>
            ))}
          </div>
        </div>
      )}
      {matched.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground">{t("coverage.matched")}</p>
          <div className="flex flex-wrap gap-2">
            {matched.map((term) => (
              <Badge key={term} variant="secondary" className="font-normal">
                {term}
              </Badge>
            ))}
          </div>
        </div>
      )}
      {coverage.stuffed.length > 0 && (
        <p className="text-xs leading-normal text-muted-foreground">
          {t("coverage.stuffed", { terms: coverage.stuffed.join(", ") })}
        </p>
      )}
    </div>
  );
}

function FixesCard({ recommendations, onApplyFix, applyingFix, appliedFixes, locked, reviewing }) {
  const t = useTranslations("tailor.ats");
  return (
    <div className={cn("space-y-3 p-3", CARD)}>
      <div className="space-y-1">
        <p className="text-sm leading-none font-semibold text-foreground">{t("fixes.title")}</p>
        <p className="text-xs leading-normal text-muted-foreground">
          {t("fixes.description")}
        </p>
      </div>
      <ul className="space-y-2">
        {recommendations.map((rec) => {
          const applied = appliedFixes.includes(rec);
          const applying = applyingFix === rec;
          return (
            <li key={rec} className={cn("flex items-start justify-between gap-3 rounded-md border p-3 text-sm", LINE)}>
              <span className="leading-snug">{rec}</span>
              {applied ? (
                <span className="inline-flex shrink-0 items-center gap-1 py-1 text-xs font-medium text-[var(--landing-success)]">
                  <CheckCircleIcon weight="fill" aria-hidden="true" />
                  {t("fixes.applied")}
                </span>
              ) : (
                onApplyFix && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-control-sm shrink-0 px-3 text-xs"
                    disabled={Boolean(applyingFix) || reviewing}
                    aria-busy={applying}
                    aria-label={t("fixes.applyAria", { fix: rec })}
                    onClick={() => onApplyFix(rec)}
                  >
                    {applying ? <SpinnerGapIcon className="animate-spin" /> : locked ? <CrownIcon aria-hidden="true" /> : <MagicWandIcon />}
                    {applying ? t("fixes.applying") : t("fixes.apply")}
                  </Button>
                )
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** One suggestion: the line as it is now, the new line, and a button to swap them. */
function SuggestionRow({ suggestion, cv, onFixes, busy }) {
  const t = useTranslations("tailor.ats");
  const applied = isApplied(cv, suggestion);
  const actionable = applied || canApply(cv, suggestion);
  return (
    <li className={cn("space-y-2 p-3", CARD)}>
      <div className="flex items-start gap-2">
        <span className={cn("mt-2 size-2 shrink-0 rounded-full", IMPACT[suggestion.impact].dot)} aria-hidden="true" />
        <p className="min-w-0 flex-1 text-sm leading-snug">{suggestion.issue}</p>
        <Badge variant="secondary" className="shrink-0">
          {t(`impact.${suggestion.impact}`)}
        </Badge>
      </div>
      {suggestion.section && <p className="text-xs text-muted-foreground">{t("review.inSection", { section: suggestion.section })}</p>}
      {suggestion.original && (
        <div className="space-y-1">
          <p className="text-xs font-medium text-muted-foreground">{applied ? t("review.before") : t("review.now")}</p>
          <p className="text-sm leading-normal break-words text-muted-foreground">{suggestion.original}</p>
        </div>
      )}
      {suggestion.rewrite && (
        <div className="space-y-1 rounded bg-[var(--landing-paper-soft)] p-2">
          <p className="text-xs font-medium text-muted-foreground">{applied ? t("review.now") : t("review.suggested")}</p>
          <p className="text-sm leading-normal break-words text-foreground">{suggestion.rewrite}</p>
        </div>
      )}
      {actionable ? (
        <div className="flex items-center justify-end gap-3">
          {applied && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--landing-success)]">
              <CheckCircleIcon weight="fill" aria-hidden="true" />
              {t("fixes.applied")}
            </span>
          )}
          {/* One button for both states, so keyboard focus stays put after a click. */}
          <Button
            type="button"
            size="sm"
            variant={applied ? "ghost" : "outline"}
            className="h-control-sm shrink-0 px-3 text-xs"
            disabled={busy}
            aria-label={t(applied ? "review.undoAria" : "fixes.applyAria", { fix: suggestion.issue })}
            onClick={() => onFixes([applied ? reverseFix(suggestion) : suggestion], { undo: applied })}
          >
            {applied ? <ArrowCounterClockwiseIcon /> : <MagicWandIcon />}
            {applied ? t("review.undo") : t("fixes.apply")}
          </Button>
        </div>
      ) : (
        <p className="text-xs leading-normal text-muted-foreground">{t("review.editYourself")}</p>
      )}
    </li>
  );
}

function AiReviewResults({ review, cv, onFixes, busy }) {
  const t = useTranslations("tailor.ats");
  const open = review.suggestions.filter((suggestion) => canApply(cv, suggestion));
  return (
    <div className="space-y-3">
      {review.summary && <p className="text-sm leading-normal text-muted-foreground">{review.summary}</p>}
      {review.suggestions.length > 0 && (
        <div className="space-y-2">
          <div className="flex min-h-control-sm flex-wrap items-center justify-between gap-2">
            <h5 className="text-sm font-semibold">{t("review.suggestions")}</h5>
            {open.length > 0 && (
              <Button type="button" size="sm" disabled={busy} onClick={() => onFixes(open)}>
                <MagicWandIcon />
                {t("review.applyAll", { count: open.length })}
              </Button>
            )}
          </div>
          <ul className="space-y-2">
            {review.suggestions.map((suggestion) => (
              <SuggestionRow
                key={`${suggestion.section ?? ""}:${suggestion.issue}`}
                suggestion={suggestion}
                cv={cv}
                onFixes={onFixes}
                busy={busy}
              />
            ))}
          </ul>
        </div>
      )}
      {review.strengths.length > 0 && (
        <div className="space-y-2">
          <h5 className="text-sm font-semibold">{t("review.strengths")}</h5>
          <ul className="list-outside list-disc space-y-1 ps-4 text-sm text-muted-foreground">
            {review.strengths.map((strength) => (
              <li key={strength}>{strength}</li>
            ))}
          </ul>
        </div>
      )}
      {review.jdAlignment && (
        <div className={cn("space-y-2 p-3", CARD)}>
          <h5 className="text-sm font-semibold">{t("review.againstJob")}</h5>
          {review.jdAlignment.verdict && (
            <p className="text-sm leading-normal text-muted-foreground">{review.jdAlignment.verdict}</p>
          )}
          {review.jdAlignment.missingConcepts.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">{t("review.notShown")}</p>
              <div className="flex flex-wrap gap-2">
                {review.jdAlignment.missingConcepts.map((concept) => (
                  <Badge key={concept} variant="outline" className="font-normal">
                    {concept}
                  </Badge>
                ))}
              </div>
            </div>
          )}
          {review.jdAlignment.strengths.length > 0 && (
            <ul className="list-outside list-disc space-y-1 ps-4 text-sm text-muted-foreground">
              {review.jdAlignment.strengths.map((strength) => (
                <li key={strength}>{strength}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      <p className="text-xs leading-normal text-muted-foreground">
        {t("review.disclaimer")}
      </p>
    </div>
  );
}

function AiReviewCard({ cv, jobData, findings, review, onFixes, applyingFix }) {
  const t = useTranslations("tailor.ats");
  return (
    <div className={cn("space-y-3 p-3", CARD)}>
      <div className="flex items-center gap-2">
        <SparkleIcon className="size-4 shrink-0 text-[var(--landing-accent)]" />
        <h4 className="text-sm font-semibold text-foreground">{t("review.title")}</h4>
      </div>
      <p className="text-sm leading-normal text-muted-foreground">
        {t("review.description")}
      </p>
      <p className="text-xs leading-normal text-muted-foreground">
        {jobData
          ? t("review.sendsWithJob")
          : t("review.sends")}
      </p>
      <Button size="sm" variant={review.data ? "outline" : "default"} disabled={review.isPending || Boolean(applyingFix) || !cv} onClick={() => review.mutate({ cv, findings })}>
        {review.isPending ? <SpinnerGapIcon className="animate-spin" /> : <SparkleIcon />}
        {review.isPending ? t("review.reviewing") : review.data ? t("review.runAgain") : t("review.run")}
      </Button>
      {review.data && <AiReviewResults review={review.data} cv={cv} onFixes={onFixes} busy={Boolean(applyingFix)} />}
    </div>
  );
}

export default function ATSScoreCard({
  atsData,
  isLoading,
  preScore,
  // Parts of the score for the CV before tailoring, from the same posting.
  preParts,
  cv,
  jobData,
  review,
  onReviewFixes,
  onApplyFix,
  applyingFix = null,
  appliedFixes = [],
  locked = false,
  fixGain = 0,
}) {
  const t = useTranslations("tailor.ats");
  // Skeleton on the first check only. A rescore after a fix keeps the old
  // report on screen, so the score counts from old to new instead of from 0.
  if (isLoading && !atsData) {
    return (
      <div className={cn("space-y-3 p-3", CARD)}>
        <p className="text-sm font-semibold text-foreground">{t("checking")}</p>
        <Skeleton className="h-10 w-24" />
        <Skeleton className="h-1.5 w-full rounded-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  if (!atsData) {
    return (
      <div className={cn("rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground", LINE)}>
        {t("empty")}
      </div>
    );
  }

  const { findings = [], categories = [], parts = [], coverage, recommendations = [] } = atsData;
  const inCategory = (key) => findings.filter((f) => f.category === key);
  const openCategories = categories.filter((c) => inCategory(c.key).length > 0).map((c) => c.key);

  return (
    <div className="space-y-4">
      <ScoreHeader report={atsData} preScore={preScore} checking={isLoading} fixGain={fixGain} />
      {parts.length > 0 && <ScoreParts parts={parts} preParts={preParts} />}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="text-sm font-semibold text-foreground">{t("checksTitle")}</h4>
        <p className="text-xs text-muted-foreground">
          {t("checksPassed", { passed: atsData.passedChecks, total: atsData.totalChecks })}
        </p>
      </div>
      <Accordion type="multiple" defaultValue={openCategories} className={cn("rounded-md border px-3", LINE)}>
        {categories.map((category) => (
          <CategorySection key={category.key} category={category} findings={inCategory(category.key)} />
        ))}
        <WritingSection tips={inCategory("content")} />
      </Accordion>
      {coverage && <JdCoverage coverage={coverage} />}
      {recommendations.length > 0 && (
        <FixesCard
          recommendations={recommendations}
          onApplyFix={onApplyFix}
          applyingFix={applyingFix}
          appliedFixes={appliedFixes}
          locked={locked}
          reviewing={review.isPending}
        />
      )}
      <AiReviewCard
        cv={cv}
        jobData={jobData}
        findings={findings}
        review={review}
        onFixes={onReviewFixes}
        applyingFix={applyingFix}
      />
      <p className="text-xs leading-normal text-muted-foreground">
        {t("footer")}
      </p>
    </div>
  );
}
