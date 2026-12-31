"use client";

import { useId, useState } from "react";
import { useTranslations } from "next-intl";
import {
  ArrowRightIcon,
  CheckCircleIcon,
  MagicWandIcon,
  PlusIcon,
  SparkleIcon,
  SpinnerGapIcon,
  ArrowCounterClockwiseIcon,
} from "@phosphor-icons/react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AnimatedNumber } from "@/components/charts/AnimatedNumber";
import { CATEGORIES } from "@/lib/ats/rules";
import { applyConfirmation } from "@/lib/cv-confirm";
import { applyReviewFixes, canApply, isApplied, reverseFix } from "@/lib/review-fixes";
import { isSkillTerm, missingTerms } from "@/lib/term-edits";
import { isDateField, isOneField, readField } from "@/lib/cv-field";
import { atsReport, pointsAvailable } from "@/lib/ats/score";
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

/** "Engineer, Acme" for a finding on one role or course, so "this position" has a name. */
function entryName(cv, path) {
  const [section, index] = path.split(".");
  const entry = cv?.[section]?.[index];
  return [entry?.position || entry?.degree, entry?.company || entry?.institution].filter(Boolean).join(", ");
}

const INPUT_TYPE = { "basics.email": "email", "basics.phone": "tel" };

/** Fills in the missing detail without leaving the finding. */
function FieldFix({ finding, label, cv, onField }) {
  const t = useTranslations("tailor.finish.field");
  const id = useId();
  const [value, setValue] = useState("");
  const [error, setError] = useState(null);
  const { path } = finding;
  const isDate = isDateField(path);

  const save = (next) => {
    const change = readField(cv, { path, value: next });
    setError(change.code ?? null);
    if (!change.code) onField(change);
  };

  return (
    <form
      className="flex flex-col gap-2 ps-4"
      onSubmit={(event) => {
        event.preventDefault();
        save(value);
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        {/^work\.\d+\.endDate$/.test(path) && (
          <Button type="button" size="sm" variant="outline" className="min-h-11 sm:min-h-control-sm" onClick={() => save("Present")}>
            {t("stillHere")}
          </Button>
        )}
        <Input
          // Browsers without a month picker show a text box, hence the placeholder.
          type={isDate ? "month" : (INPUT_TYPE[path] ?? "text")}
          placeholder={isDate ? "YYYY-MM" : undefined}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          aria-label={label}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? id : undefined}
          className="w-44 min-w-0"
        />
        <Button type="submit" size="sm" className="min-h-11 sm:min-h-control-sm" disabled={!value.trim()}>
          {t("save")}
        </Button>
      </div>
      {error && (
        <p id={id} role="alert" className="text-xs text-destructive">
          {t(`errors.${error}`)}
        </p>
      )}
    </form>
  );
}

/**
 * One finding. With `onJump`, a button under it takes the user to the field.
 * With `onField`, a finding about one field is fixed right in the row, and any
 * other gets an edit button that calls `onEdit`.
 */
export function FindingRow({ finding, location, onJump, cv, onField, onEdit }) {
  const t = useTranslations("tailor.ats");
  const severity = SEVERITY[finding.severity];
  const entry = entryName(cv, finding.path);
  return (
    <li className={cn("space-y-2 p-3", CARD)}>
      <div className="flex items-start gap-2">
        <span className={cn("mt-2 size-2 shrink-0 rounded-full", severity.dot)} aria-hidden="true" />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-sm leading-snug font-medium">{findingText(t, finding, "title")}</p>
          {entry && <p className="text-xs font-medium text-foreground">{entry}</p>}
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
      {onField && finding.severity !== "tip" && finding.code !== "REPEATED_DATES" && isOneField(finding.path) ? (
        <FieldFix finding={finding} label={findingText(t, finding, "title")} cv={cv} onField={onField} />
      ) : (
        onEdit && (
          <Button type="button" size="sm" variant="outline" className="ms-4 gap-2" onClick={() => onEdit(finding.path)}>
            {t("editThis")}
            <ArrowRightIcon className="rtl:rotate-180" />
          </Button>
        )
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

const KEYWORDS_ID = "ats-keywords";
const REVIEW_ID = "ats-review";
const CHECKS_ID = "ats-checks";
const scrollTo = (id) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "center" });

/**
 * Every part of the number, so a user can redo the sum. A part that is not full
 * says what is holding it back and has a button to the place that raises it.
 */
function ScoreParts({ parts, preParts = [], experience, workField, onJump, onReview }) {
  const t = useTranslations("tailor.ats.parts");
  const before = new Map(preParts.map((part) => [part.key, part.score]));
  const room = new Map(pointsAvailable(parts).map((part) => [part.key, part.points]));
  const { requiredYears, cvYears, levelGap } = experience ?? {};
  const shortOfYears = requiredYears && (cvYears ?? 0) < requiredYears;
  const raise = {
    skills: { text: t("how.keywords"), label: t("do.keywords"), go: () => scrollTo(KEYWORDS_ID) },
    keywords: { text: t("how.keywords"), label: t("do.keywords"), go: () => scrollTo(KEYWORDS_ID) },
    experience: {
      text: [
        shortOfYears && t("how.years", { required: requiredYears, have: cvYears ?? 0 }),
        levelGap && t("how.level"),
        t("how.experience"),
      ]
        .filter(Boolean)
        .join(" "),
      label: t("do.experience"),
      go: () => onJump(workField("startDate")),
    },
    readability: { text: t("how.readability"), label: t("do.readability"), go: () => scrollTo(CHECKS_ID) },
    bullets: { text: t("how.bullets"), label: t("do.bullets"), go: onReview },
  };
  return (
    <div className={cn("space-y-3 p-3", CARD)}>
      <p className="text-sm leading-none font-semibold text-foreground">{t("title")}</p>
      <ul className="space-y-4">
        {parts.map(({ key, score, weight }) => {
          const tone = scoreTone(score);
          return (
            <li key={key} className="space-y-2">
              <div className="flex items-baseline gap-2 text-xs">
                <span className="min-w-0 flex-1 text-sm font-medium text-foreground">{t(key)}</span>
                <span className="hidden shrink-0 text-muted-foreground sm:inline">{t("weight", { weight })}</span>
                {before.has(key) && before.get(key) !== score && (
                  <span className="shrink-0 text-muted-foreground tabular-nums">{t("was", { score: before.get(key) })}</span>
                )}
                <span className={cn("w-8 shrink-0 text-end text-sm font-semibold tabular-nums", tone.text)}>{score}</span>
              </div>
              <div className="h-1 overflow-hidden rounded-full bg-[var(--landing-paper-strong)]" aria-hidden="true">
                <div className={cn("h-full rounded-full", tone.bar)} style={{ width: `${score}%` }} />
              </div>
              {room.has(key) && (
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs leading-5 text-muted-foreground">
                    <span className="font-medium text-foreground">{t("roomPoints", { points: room.get(key) })} </span>
                    {raise[key].text}
                  </p>
                  <Button type="button" size="sm" variant="outline" className="shrink-0 self-start" onClick={raise[key].go}>
                    {raise[key].label}
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ScoreHeader({ report, preScore, fixGain = 0 }) {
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
        {fixGain > 0 ? (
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

function CategorySection({ category, findings, ...rowProps }) {
  const t = useTranslations("tailor.ats");
  return (
    <AccordionItem value={category.key} className={LINE}>
      <AccordionTrigger className="hover:no-underline">
        <span className="flex min-w-0 flex-1 items-center gap-2 pe-2">
          <span className="min-w-0 truncate">{categoryText(t, category.key, "label", category.label)}</span>
          <Badge variant="secondary" className="shrink-0 tabular-nums">
            {findings.some((f) => f.severity !== "tip") ? t("toFix", { count: findings.length }) : t("passed")}
          </Badge>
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
              <FindingRow key={`${finding.code}-${finding.path}`} finding={finding} {...rowProps} />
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

/**
 * Tick what is true, then add it. `gains` holds the points a term would add on
 * its own. `more` is a second group under its own label. `note` turns the
 * ticks into a line about what adding them does.
 */
export function TermPicker({ terms, more = [], moreLabel, gains, note, onAdd, children }) {
  const t = useTranslations("tailor.finish.terms");
  const [picked, setPicked] = useState([]);
  const ticked = picked.filter((term) => terms.includes(term) || more.includes(term));
  const message = ticked.length > 0 && note?.(ticked);
  const chips = (list) => (
    <div className="flex flex-wrap gap-2">
      {list.map((term) => (
        <label
          key={term}
          className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-[var(--landing-line)] px-3 text-sm text-foreground has-checked:border-[var(--landing-ink)] has-checked:bg-[var(--landing-paper-soft)] has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50 sm:min-h-9"
        >
          <input
            type="checkbox"
            className="size-4 accent-[var(--landing-ink)]"
            checked={ticked.includes(term)}
            onChange={(event) =>
              setPicked((list) => (event.target.checked ? [...list, term] : list.filter((other) => other !== term)))
            }
          />
          {term}
          {gains?.get(term) > 0 && (
            <span className="text-xs font-medium tabular-nums text-[var(--landing-success)]">+{gains.get(term)}</span>
          )}
        </label>
      ))}
    </div>
  );
  return (
    <>
      <fieldset className="flex flex-col gap-3">
        <legend className="sr-only">{t("title")}</legend>
        {chips(terms)}
        {more.length > 0 && (
          <>
            {moreLabel && <p className="text-xs leading-5 text-muted-foreground">{moreLabel}</p>}
            {chips(more)}
          </>
        )}
      </fieldset>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <button
          type="button"
          className="dashboard-primary-btn dashboard-primary-btn-sm"
          disabled={!ticked.length}
          onClick={() => onAdd(ticked)}
        >
          <PlusIcon size={16} aria-hidden="true" />
          {ticked.length ? t("addCount", { count: ticked.length }) : t("add")}
        </button>
        {/* With some ticked, declining the rest would throw the ticks away. */}
        {!ticked.length && children}
        <p role="status" className="text-xs leading-5 font-medium text-foreground tabular-nums">
          {message}
        </p>
      </div>
    </>
  );
}

/** The job's words, and a way to add every one the CV lacks. */
function JdCoverage({ coverage, cv, jobData, score, edits, locked, workField, onAddTerms, onFixes, onJump }) {
  const t = useTranslations("tailor.ats");
  if (coverage.total === 0) {
    return (
      <p id={KEYWORDS_ID} className={cn("rounded-md border border-dashed p-3 text-xs leading-normal text-muted-foreground", LINE)}>
        {t("coverage.empty")}
      </p>
    );
  }

  const missing = missingTerms(jobData, coverage);
  const skills = missing.filter((term) => isSkillTerm(term, jobData));
  const words = missing.filter((term) => !isSkillTerm(term, jobData));
  const editFor = (word) => edits.find((edit) => edit.terms.includes(word) && canApply(cv, edit));
  // The skill list and the keyword list overlap: "Tableau" and "tableau".
  const matched = [...new Map([...coverage.matched, ...coverage.skillsMatched].map((term) => [term.toLowerCase(), term])).values()];
  // A free account's page holds a shortened CV, so a sum on it would be wrong.
  const gains = locked
    ? null
    : new Map(skills.map((term) => [term, atsReport(applyConfirmation(cv, { term }), jobData).score - score]));

  return (
    <div id={KEYWORDS_ID} className={cn("scroll-mt-32 space-y-4 p-3", CARD)}>
      <div className="space-y-1">
        <p className="text-sm font-semibold text-foreground">{t("coverage.title")}</p>
        <p className="text-xs leading-normal text-muted-foreground">
          {t("coverage.found", { matched: coverage.matchedCount, total: coverage.total })}
        </p>
      </div>
      {skills.length > 0 && (
        <div className="space-y-3">
          <p className="text-xs leading-5 text-muted-foreground">{t("coverage.skillsHint")}</p>
          <TermPicker terms={skills} gains={gains} onAdd={onAddTerms} />
        </div>
      )}
      {words.length > 0 && (
        <div className="space-y-3">
          <p className="text-xs leading-5 text-muted-foreground">
            {t("coverage.wordsHint")} {words.some(editFor) && t("coverage.wandHint")}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {words.map((word) => {
              const edit = editFor(word);
              return edit ? (
                <Button
                  key={word}
                  type="button"
                  size="sm"
                  variant="outline"
                  className="font-normal"
                  title={edit.rewrite}
                  aria-label={t("fixes.applyAria", { fix: edit.rewrite })}
                  onClick={() => onFixes([edit])}
                >
                  <MagicWandIcon aria-hidden="true" />
                  {word}
                </Button>
              ) : (
                <Badge key={word} variant="outline" className="font-normal">
                  {word}
                </Badge>
              );
            })}
          </div>
          <Button type="button" size="sm" variant="outline" onClick={() => onJump(workField("description"))}>
            {t("coverage.editLines")}
          </Button>
        </div>
      )}
      {matched.length > 0 && (
        <details className="space-y-2">
          <summary className="cursor-pointer text-xs font-medium text-muted-foreground">
            {t("coverage.matched")} ({matched.length})
          </summary>
          <div className="mt-2 flex flex-wrap gap-2">
            {matched.map((term) => (
              <Badge key={term} variant="secondary" className="font-normal">
                {term}
              </Badge>
            ))}
          </div>
        </details>
      )}
      {coverage.stuffed.length > 0 && (
        <p className="text-xs leading-normal text-muted-foreground">
          {t("coverage.stuffed", { terms: coverage.stuffed.join(", ") })}
        </p>
      )}
    </div>
  );
}

/** One line edit: the line now, the new line, and one button that applies or undoes it. */
export function EditRow({ edit, cv, note, onFixes, children }) {
  const t = useTranslations("tailor.ats");
  const applied = isApplied(cv, edit);
  return (
    <li className="flex flex-col gap-3 rounded-md border border-[var(--landing-line)] p-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0 space-y-2">
        <p className="text-xs leading-5 break-words text-muted-foreground">
          <span className="font-medium">{t(applied ? "review.before" : "review.now")}: </span>
          {edit.original}
        </p>
        <p className="text-sm leading-6 break-words text-foreground">{edit.rewrite}</p>
        {note && <p className="text-xs leading-5 text-muted-foreground">{note}</p>}
        {children}
      </div>
      {/* One button for both states, so keyboard focus stays put after a click. */}
      <button
        type="button"
        className="dashboard-secondary-btn dashboard-secondary-btn-sm shrink-0 self-start"
        aria-label={t(applied ? "review.undoAria" : "fixes.applyAria", { fix: edit.rewrite })}
        onClick={() => onFixes([applied ? reverseFix(edit) : edit], { undo: applied })}
      >
        {applied ? <ArrowCounterClockwiseIcon size={16} aria-hidden="true" /> : <MagicWandIcon size={16} aria-hidden="true" />}
        {t(applied ? "review.undo" : "fixes.apply")}
      </button>
    </li>
  );
}

function BulletList({ items }) {
  return (
    <ul className="list-outside list-disc space-y-1 ps-4 text-sm leading-6 text-muted-foreground">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

/**
 * The AI's take on the bullets. The edits come first, since they are what the
 * user came for. The prose sits folded underneath.
 */
function AiReviewCard({ cv, jobData, score, locked, findings, review, onFixes }) {
  const t = useTranslations("tailor.ats");
  const tEdits = useTranslations("tailor.finish.edits");
  const data = review.isPending ? null : review.data;
  const run = () => review.mutate({ cv, findings });

  if (!data) {
    return (
      <div id={REVIEW_ID} className={cn("flex scroll-mt-32 flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between", CARD)}>
        <div className="space-y-1">
          <h4 className="text-sm font-semibold text-foreground">{t("review.title")}</h4>
          <p className="text-xs leading-5 text-muted-foreground" aria-live="polite">
            {review.isPending ? t("review.reviewing") : `${t("review.description")} ${t(jobData ? "review.sendsWithJob" : "review.sends")}`}
          </p>
        </div>
        <Button size="sm" className="shrink-0 self-start sm:self-center" disabled={review.isPending || !cv} aria-busy={review.isPending} onClick={run}>
          {review.isPending ? <SpinnerGapIcon className="animate-spin motion-reduce:animate-none" /> : <SparkleIcon />}
          {t("review.run")}
        </Button>
      </div>
    );
  }

  const rows = data.suggestions.filter((s) => canApply(cv, s) || isApplied(cv, s));
  const open = rows.filter((s) => canApply(cv, s));
  const byHand = data.suggestions.filter((s) => !rows.includes(s));
  const after = open.length && !locked ? atsReport(applyReviewFixes(cv, open), jobData).score : score;
  const { jdAlignment } = data;

  return (
    <div id={REVIEW_ID} className={cn("scroll-mt-32 space-y-4 p-3", CARD)}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h4 className="text-sm font-semibold text-foreground">
            {rows.length ? t("review.found", { count: rows.length }) : t("review.none")}
          </h4>
          {rows.length > 0 && (
            <p className="text-xs leading-5 text-muted-foreground">
              {!open.length ? tEdits("done") : after === score ? tEdits("hint") : t("review.changesTo", { from: score, to: after })}
            </p>
          )}
        </div>
        {open.length > 0 && (
          <button
            type="button"
            className="dashboard-primary-btn dashboard-primary-btn-sm w-full shrink-0 sm:w-auto"
            onClick={() => onFixes(open)}
          >
            <MagicWandIcon size={16} aria-hidden="true" />
            {t("review.applyAll", { count: open.length })}
          </button>
        )}
      </div>
      {rows.length > 0 && (
        <ul className="space-y-2">
          {rows.map((s) => (
            <EditRow key={s.original} edit={s} cv={cv} note={s.issue} onFixes={onFixes} />
          ))}
        </ul>
      )}
      {byHand.length > 0 && (
        <details open={!rows.length}>
          <summary className="cursor-pointer text-sm font-medium text-foreground">{t("review.byHand", { count: byHand.length })}</summary>
          <ul className="mt-2 space-y-3">
            {byHand.map((s) => (
              <li key={`${s.original}:${s.issue}`} className="text-sm leading-6 text-foreground">
                {s.issue}
                {s.original && <span className="block text-xs leading-5 text-muted-foreground">{s.original}</span>}
              </li>
            ))}
          </ul>
        </details>
      )}
      <details>
        <summary className="cursor-pointer text-sm font-medium text-foreground">{t("review.more")}</summary>
        <div className="mt-2 space-y-3">
          {data.summary && <p className="text-sm leading-6 text-muted-foreground">{data.summary}</p>}
          {data.strengths.length > 0 && (
            <>
              <h5 className="text-sm font-semibold">{t("review.strengths")}</h5>
              <BulletList items={data.strengths} />
            </>
          )}
          {jdAlignment && (
            <>
              <h5 className="text-sm font-semibold">{t("review.againstJob")}</h5>
              {jdAlignment.verdict && <p className="text-sm leading-6 text-muted-foreground">{jdAlignment.verdict}</p>}
              <BulletList items={jdAlignment.strengths} />
              {jdAlignment.missingConcepts.length > 0 && (
                <p className="text-sm leading-6 text-muted-foreground">
                  {t("review.notShown")}: {jdAlignment.missingConcepts.join(", ")}
                </p>
              )}
            </>
          )}
          <p className="text-xs leading-5 text-muted-foreground">{t("review.disclaimer")}</p>
        </div>
      </details>
      <Button size="sm" variant="ghost" onClick={run}>
        <SparkleIcon />
        {t("review.runAgain")}
      </Button>
    </div>
  );
}

export default function ATSScoreCard({
  atsData,
  preScore,
  // Parts of the score for the CV before tailoring, from the same posting.
  preParts,
  cv,
  jobData,
  review,
  onReviewFixes,
  onField,
  onJump,
  // Line edits prepared for the job's words, from /api/ats-fixes.
  edits = [],
  onAddTerms,
  locked = false,
  fixGain = 0,
}) {
  const t = useTranslations("tailor.ats");

  if (!atsData) {
    return (
      <div className={cn("rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground", LINE)}>
        {t("empty")}
      </div>
    );
  }

  const { findings = [], categories = [], parts = [], coverage } = atsData;
  const inCategory = (key) => findings.filter((f) => f.category === key);
  const startReview = () => {
    if (!review.data && !review.isPending) review.mutate({ cv, findings });
    scrollTo(REVIEW_ID);
  };
  // A free account's roles are read-only, so there is no field to focus.
  const workField = (name) => (cv?.work?.length && !locked ? `work.0.${name}` : "work");
  const openCategories = categories.filter((c) => inCategory(c.key).length > 0).map((c) => c.key);

  return (
    <div className="space-y-4">
      <ScoreHeader report={atsData} preScore={preScore} fixGain={fixGain} />
      {parts.length > 0 && (
        <ScoreParts parts={parts} preParts={preParts} experience={atsData.experience} workField={workField} onJump={onJump} onReview={startReview} />
      )}
      {coverage && (
        <JdCoverage
          coverage={coverage}
          cv={cv}
          jobData={jobData}
          score={atsData.score}
          edits={edits}
          locked={locked}
          workField={workField}
          onAddTerms={onAddTerms}
          onFixes={onReviewFixes}
          onJump={onJump}
        />
      )}
      <AiReviewCard cv={cv} jobData={jobData} score={atsData.score} locked={locked} findings={findings} review={review} onFixes={onReviewFixes} />
      <div id={CHECKS_ID} className="flex scroll-mt-32 flex-wrap items-baseline justify-between gap-2">
        <h4 className="text-sm font-semibold text-foreground">{t("checksTitle")}</h4>
        <p className="text-xs text-muted-foreground">
          {t("checksPassed", { passed: atsData.passedChecks, total: atsData.totalChecks })}
        </p>
      </div>
      <Accordion type="multiple" defaultValue={openCategories} className={cn("rounded-md border px-3", LINE)}>
        {categories.map((category) => (
          <CategorySection
            key={category.key}
            category={category}
            findings={inCategory(category.key)}
            cv={cv}
            onField={onField}
            onEdit={onJump}
          />
        ))}
        <WritingSection tips={inCategory("content")} />
      </Accordion>
      <p className="text-xs leading-normal text-muted-foreground">
        {t("footer")}
      </p>
    </div>
  );
}
