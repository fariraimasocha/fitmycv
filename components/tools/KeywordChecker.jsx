"use client";

// Client-side keyword checker used by /ats-resume-checker (match mode),
// /free-ats-keyword-checker (keywords mode) and /missing-resume-keywords
// (gaps mode).
//
// ponytail: the extraction runs entirely in the browser. No API route, no
// model call, no storage. A dropped PDF is read locally with unpdf. It is a
// heuristic, not the tailoring engine, and that is the point: it costs
// nothing to run and never sends anyone's CV anywhere. The rewrite CTA saves
// the job text and sends signed-in users straight into /dashboard/tailor.

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useTranslations } from "next-intl";
import { ArrowRightIcon, CheckIcon, XIcon } from "@phosphor-icons/react";
import { toast } from "sonner";

import ResumeFileField from "@/components/tools/ResumeFileField";
import LeadEmailCapture from "@/components/tools/LeadEmailCapture";
import ToolShell, {
  ToolStepActions,
  ToolStepBack,
} from "@/components/tools/ToolShell";
import {
  CV_JOB_STEPS,
  JOB_ONLY_STEPS,
} from "@/components/tools/ToolStepper";
import {
  CopyButton,
  TOOL_PRIVACY,
  ToolMatchBar,
  ToolProgress,
  ToolScoreRing,
  ToolSubmitButton,
  useToolRun,
} from "@/components/tools/tool-run";
import { revealDelay, wordCount } from "@/components/tools/reveal";
import { useWebviewGate } from "@/components/landing/WebviewGateProvider";
import { readJobDraft, saveAtsHandoff, saveCvHandoff, saveJobDraft } from "@/lib/ats-handoff";
import { isLinkOnly } from "@/lib/ats-detect";
import { trackEvent } from "@/lib/analytics";
import { extractTerms, stem, tokenize } from "@/lib/keywords";
import { scoreResumeJobMatch } from "@/lib/resume-job-match";

// The score is the peak of this tool: ToolScoreRing fills, counts up, and
// glows once on a strong match.
const HIGH_MATCH_SCORE = 75;
const MIN_JOB_CHARS = 40;

// Match results sit in one card per section, so the score, the gaps and the
// fixes read as separate answers rather than one long list.
const RESULT_CARD =
  "rounded-2xl border border-[var(--landing-line)] bg-[var(--landing-paper)] p-5 sm:p-6";
const CARD_HEADING = "font-outfit text-base font-extrabold text-[var(--landing-ink)]";

// The fixes worth making, built from the job match detail so each line is
// translated and every one traces to a number in the result.
// ponytail: seniority is left out because its labels are English words. Add
// it once those labels have translations.
function improvementLines(detail, t) {
  const { skills, keywords, experience } = detail;
  const lines = skills.missing.slice(0, 3).map((skill) => t("improveSkill", { skill }));
  if (keywords.stuffed.length) {
    lines.push(t("improveStuffed", { terms: keywords.stuffed.slice(0, 3).join(", ") }));
  }
  const required = experience.requiredYears;
  if (required && (experience.cvYears === null || experience.cvYears < required)) {
    lines.push(
      experience.cvYears === null
        ? t("improveYearsNone", { required })
        : t("improveYears", { required, have: experience.cvYears })
    );
  }
  if (lines.length < 4 && skills.strong.length) {
    lines.push(t("improveProof", { skill: skills.strong[0] }));
  }
  return lines.slice(0, 4);
}

// Returns the message key of the bottom handoff card.
function handoffKey({ gapsMode, score }) {
  if (typeof score === "number" && score >= HIGH_MATCH_SCORE) return "handoffHigh";
  return gapsMode ? "handoffGaps" : "handoffMatch";
}

export default function KeywordChecker({ mode = "match" }) {
  const matchMode = mode === "match";
  const gapsMode = mode === "gaps";
  // Both scoring modes need the CV as well as the posting.
  const needsCv = matchMode || gapsMode;
  const t = useTranslations("pages.tools.keywordChecker");
  const router = useRouter();
  const { data: session } = useSession();
  const gate = useWebviewGate();
  const [step, setStep] = useState(1);
  const [jobText, setJobText] = useState("");
  const [cvText, setCvText] = useState("");
  const [cvBusy, setCvBusy] = useState(false);
  const tool = `ats_checker_${mode}`;
  const { running, ran, start, reset } = useToolRun(tool);
  const steps = needsCv ? CV_JOB_STEPS : JOB_ONLY_STEPS;
  const resultsStep = needsCv ? 3 : 2;
  // Shown under the button, not as a toast. Toasts in the corner were missed
  // and the button looked like it did nothing.
  const [formError, setFormError] = useState("");
  // Runs started on this page. From the second one on, the result offers the
  // rewrite more directly: someone iterating wants the fix, not another score.
  const [runs, setRuns] = useState(0);

  // Someone who goes to sign-in and comes back should find the posting still
  // pasted. Read after mount, the server has no storage.
  useEffect(() => {
    const draft = readJobDraft();
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of the sessionStorage draft on mount */
    if (draft) setJobText(draft);
  }, []);

  const result = useMemo(() => {
    if (!ran || jobText.trim().length < MIN_JOB_CHARS) return null;

    const withCv = mode === "match" || mode === "gaps";
    const terms = extractTerms(jobText, withCv ? 24 : 30);
    if (!withCv) return { terms };

    // A phrase counts as covered when the CV contains all of its words.
    // Requiring the exact adjacent wording would report "payments platform" as
    // missing from a CV that says "built the payments service".
    const cvStems = new Set(tokenize(cvText).map(stem));
    const scored = terms.map((item) => ({
      ...item,
      present: item.words.every((word) => cvStems.has(stem(word))),
    }));
    const missing = scored.filter((item) => !item.present);

    if (mode === "gaps") {
      return {
        terms: scored,
        // Gaps mode ranks by the honest mention count, not the ranking weight,
        // because the count is the number shown next to each term.
        missing: [...missing].sort(
          (a, b) => b.count - a.count || a.term.localeCompare(b.term)
        ),
        covered: scored.filter((item) => item.present),
      };
    }

    const weightTotal = scored.reduce((sum, item) => sum + item.score, 0);
    const weightHit = scored
      .filter((item) => item.present)
      .reduce((sum, item) => sum + item.score, 0);

    return {
      terms: scored,
      score: weightTotal ? Math.round((weightHit / weightTotal) * 100) : 0,
      missing,
      // Named skills, experience and stuffing come from the job match scorer,
      // so both tools read a posting the same way. The headline stays this
      // tool's keyword score.
      detail: scoreResumeJobMatch(jobText, cvText),
    };
  }, [ran, jobText, cvText, mode]);

  // One event per completed run. `result` recomputes on every keystroke in the
  // job field, because the score updates live, so the ref scopes the event to
  // the run rather than to the render. check_index is what makes the
  // iterate-against-many-postings pattern legible: someone on their eighth pass
  // is not the same user as someone on their first, and until now this page
  // sent nothing at all.
  const runReported = useRef(false);
  const checksThisSession = useRef(0);

  useEffect(() => {
    if (!ran) {
      runReported.current = false;
      return;
    }
    if (runReported.current || !result) return;

    runReported.current = true;
    checksThisSession.current += 1;
    trackEvent("ats_check_completed", {
      mode,
      check_index: checksThisSession.current,
      term_count: result.terms.length,
      ...(typeof result.score === "number" ? { score: result.score } : {}),
      ...(result.missing ? { missing_count: result.missing.length } : {}),
      ...(result.detail
        ? {
            skills_score: result.detail.skills.score,
            experience_score: result.detail.experience.score,
            stuffed_count: result.detail.keywords.stuffed.length,
          }
        : {}),
    });
  }, [ran, result, mode]);

  // On a phone the result renders below the fold, so the reveal would go
  // unseen. Bring it up once per run, not on every live rescore.
  const resultRef = useRef(null);
  useEffect(() => {
    if (!ran || !window.matchMedia("(max-width: 639px)").matches) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    resultRef.current?.scrollIntoView({ behavior: still ? "auto" : "smooth", block: "start" });
  }, [ran]);

  const jobChars = jobText.trim().length;
  const tooShort = jobChars < MIN_JOB_CHARS;
  const cvTooShort = needsCv && cvText.trim().length < 40;

  const goStep = (n) => {
    if (n < resultsStep) reset();
    setFormError("");
    setStep(n);
  };

  const submitLabel = gapsMode
    ? t("submitGaps")
    : matchMode
      ? t("submitMatch")
      : t("submitKeywords");
  const busyLabel = gapsMode
    ? t("busyGaps")
    : matchMode
      ? t("busyMatch")
      : t("busyKeywords");

  const ctaKey = handoffKey({
    gapsMode,
    score: typeof result?.score === "number" ? result.score : null,
  });

  const handleTailorHandoff = (placement) => {
    const text = jobText.trim();
    if (!text) return;
    const score =
      typeof result?.score === "number" ? result.score : null;
    const signedIn = Boolean(session?.user);
    saveAtsHandoff({
      jobText: text,
      score,
      source: gapsMode ? "gaps" : matchMode ? "match" : "keywords",
    });
    // New users skip the PDF upload: onboarding's paste box gets this CV.
    if (!signedIn && cvText.trim()) saveCvHandoff(cvText, "ats_checker");
    trackEvent("ats_handoff_cta", {
      score,
      source: gapsMode ? "gaps" : matchMode ? "match" : "keywords",
      signed_in: signedIn,
      placement,
      check_count: runs,
    });
    const dest = "/dashboard/tailor";
    if (signedIn) {
      router.push(dest);
      return;
    }
    // Ceiling: worst moment is auth mid-handoff. Say the work is safe before
    // they leave the score.
    toast.message(t("handoffToast"));
    const authUrl = `/auth?next=${encodeURIComponent(dest)}`;
    if (gate?.interceptAuth(null, authUrl)) return;
    router.push(authUrl);
  };

  // Peak = the score. End = one rewrite step, full width, right under it.
  // Top placement already beats bottom in PostHog; make that ending loud.
  const missingCount = result?.missing?.length ?? 0;
  const repeatCheck = runs >= 2;
  const nextHeadline = repeatCheck
    ? t("topRepeat", { count: runs })
    : missingCount
      ? t("topMissing", { count: missingCount })
      : t("topStrong");
  const nextCtaLabel = repeatCheck ? t("topCtaRepeat") : t("topCta");
  const topCta =
    needsCv && result ? (
      <div className="mt-6 rounded-2xl border border-[var(--landing-accent-line)] bg-[var(--landing-accent-soft)] p-5 sm:p-6">
        <p className="font-outfit text-xs font-extrabold uppercase tracking-[0.14em] text-[var(--landing-accent)]">
          {t("endProgress")}
        </p>
        <p className="mt-2 font-outfit text-base font-extrabold leading-snug text-[var(--landing-ink)] sm:text-lg">
          {nextHeadline}
        </p>
        {!session?.user ? (
          <p className="mt-1.5 text-sm leading-6 text-[var(--landing-ink-soft)]">
            {t("endSafe")}
          </p>
        ) : null}
        <button
          type="button"
          onClick={() => handleTailorHandoff("top")}
          className="landing-primary-btn group mt-4 w-full min-h-11 font-outfit text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--landing-primary-dark)] focus-visible:ring-offset-2"
        >
          {nextCtaLabel}
          <ArrowRightIcon
            size={16}
            aria-hidden="true"
            className="transition-transform duration-200 group-hover:translate-x-0.5"
          />
        </button>
      </div>
    ) : null;

  const runCheck = () => {
    if (isLinkOnly(jobText)) {
      setFormError(t("errorLink"));
      return;
    }
    if (tooShort || cvTooShort) {
      setFormError(
        tooShort && cvTooShort
          ? t("errorBoth")
          : tooShort
            ? t("errorJob")
            : t("errorCv")
      );
      return;
    }
    setFormError("");
    setRuns((n) => n + 1);
    start();
  };

  return (
    <ToolShell steps={steps} current={result ? resultsStep : step} onStepSelect={goStep}>
      {needsCv && !result && step === 1 ? (
        <div className="mx-auto w-full max-w-xl">
          <ResumeFileField
            id="cv-text"
            variant="hero"
            hideLabel
            label={t("cvLabel")}
            value={cvText}
            onChange={(text) => {
              setCvText(text);
              setFormError("");
              reset();
            }}
            onBusyChange={setCvBusy}
            onReady={(text) => {
              if (text.trim().length >= 40) setStep(2);
            }}
          />
          {!cvTooShort && !cvBusy ? (
            <ToolStepActions hint={TOOL_PRIVACY}>
              <ToolSubmitButton
                type="button"
                label="Continue"
                busyLabel={t("readingCv")}
                running={false}
                disabled={false}
                onClick={() => setStep(2)}
              />
            </ToolStepActions>
          ) : null}
          {matchMode ? (
            // Light three-column list, not cards: it explains the result
            // without competing with the drop area above it.
            <div className="mt-9 lg:-mx-24">
              <p className="font-outfit text-xs font-semibold uppercase tracking-widest text-[var(--landing-ink-faint)]">
                {t("previewHeading")}
              </p>
              <ul className="mt-3.5 grid gap-4 sm:grid-cols-3">
                {[
                  [t("previewScoreTitle"), t("previewScoreBody")],
                  [t("previewMissingTitle"), t("previewMissingBody")],
                  [t("previewCoveredTitle"), t("previewCoveredBody")],
                ].map(([title, body], i) => (
                  <li
                    key={title}
                    className={`border-s-2 ps-3.5 ${
                      i === 0 ? "border-[var(--landing-accent)]" : "border-[var(--landing-line)]"
                    }`}
                  >
                    <p className="font-outfit text-base font-semibold text-[var(--landing-ink)]">{title}</p>
                    <p className="mt-1.5 text-sm leading-normal text-[var(--landing-ink-soft)]">{body}</p>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}

      {((needsCv && !result && step === 2) || (!needsCv && step === 1)) && !running ? (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            runCheck();
          }}
          className="mx-auto flex w-full max-w-xl flex-col gap-5"
        >
          <div className="flex min-w-0 flex-col gap-2">
            <label
              htmlFor="job-text"
              className="font-outfit text-sm font-extrabold text-[var(--landing-ink)]"
            >
              {t("jobLabel")}{" "}
              <span className="font-sans text-xs font-semibold text-[var(--landing-ink-soft)]">
                {t("required")}
              </span>
            </label>
            <textarea
              id="job-text"
              value={jobText}
              onChange={(e) => {
                setJobText(e.target.value);
                saveJobDraft(e.target.value);
                setFormError("");
              }}
              rows={10}
              autoFocus={needsCv}
              required
              minLength={MIN_JOB_CHARS}
              aria-describedby="job-text-count"
              placeholder={t("jobPlaceholder")}
              className="min-w-0 w-full max-w-full resize-y rounded-2xl border border-[var(--landing-line)] bg-[var(--landing-paper)] p-4 font-sans text-base leading-6 text-[var(--landing-ink)] outline-none transition-colors placeholder:text-[var(--landing-ink-soft)] focus:border-[var(--landing-accent)] sm:text-sm"
            />
            <p
              id="job-text-count"
              aria-live="polite"
              className={`text-xs font-semibold tabular-nums ${
                tooShort
                  ? "text-[var(--landing-ink-soft)]"
                  : "text-[var(--landing-accent)]"
              }`}
            >
              {tooShort
                ? t("jobTooShort", { count: jobChars, min: MIN_JOB_CHARS })
                : t("jobAdded")}
            </p>
          </div>

          <div className="mt-2 flex flex-col items-center gap-4 sm:flex-row sm:justify-between">
            <div className="flex flex-col items-center gap-4 sm:flex-row">
              <ToolSubmitButton
                label={submitLabel}
                busyLabel={busyLabel}
                running={running}
                disabled={cvBusy}
              />
              {needsCv ? (
                <ToolStepBack label="Back to resume" onClick={() => goStep(1)} />
              ) : null}
            </div>
            {formError ? null : (
              <p className="text-center text-xs font-semibold text-[var(--landing-ink-soft)]">
                {cvBusy ? t("readingCv") : t("privacy")}
              </p>
            )}
          </div>
          {formError ? (
            <p role="alert" className="text-center text-xs font-semibold text-[var(--landing-coral)]">
              {formError}
            </p>
          ) : null}
        </form>
      ) : null}

      {((needsCv && !result && step === 2) || (!needsCv && step === 1)) && running ? (
        <div className="mx-auto w-full max-w-xl">
          <ToolProgress
            message={busyLabel}
            detail={
              needsCv
                ? t("runDetailCv", { cv: wordCount(cvText), job: wordCount(jobText) })
                : t("runDetailJob", { job: wordCount(jobText) })
            }
            lines={5}
          />
        </div>
      ) : null}

      {result ? (
        <div ref={resultRef} className="landing-rise mx-auto w-full max-w-2xl scroll-mt-24">
          {gapsMode ? (
            <>
              <p className="font-outfit text-lg font-extrabold text-[var(--landing-ink)]">
                {result.missing.length
                  ? t("gapsMissingTitle", { count: result.missing.length })
                  : t("gapsNoneTitle")}
              </p>
              <p className="mt-2 max-w-2xl text-sm leading-7 text-[var(--landing-ink-soft)]">
                {result.missing.length
                  ? t("gapsMissingBody", { total: result.terms.length, covered: result.covered.length })
                  : t("gapsNoneBody", { total: result.terms.length })}
              </p>
              {topCta}

              {result.missing.length ? (
                <div className="mt-6 flex items-center justify-between gap-3">
                  <p className="font-outfit text-xs font-extrabold uppercase tracking-[0.14em] text-[var(--landing-ink-soft)]">
                    {t("missingHeading")}
                  </p>
                  <CopyButton tool={tool} text={result.missing.map(({ term }) => term).join(", ")} />
                </div>
              ) : null}

              {result.missing.length ? (
                <ol className="mt-3 grid gap-2 sm:grid-cols-2">
                  {result.missing.map(({ term, count }, i) => (
                    <li
                      key={term}
                      style={revealDelay(i)}
                      className="tool-reveal flex items-center justify-between gap-3 rounded-xl border border-[oklch(0.62_0.19_24_/_0.3)] bg-[oklch(0.62_0.19_24_/_0.06)] px-4 py-3"
                    >
                      <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-[var(--landing-ink)]">
                        <XIcon
                          size={12}
                          aria-hidden="true"
                          className="shrink-0 text-[var(--landing-coral)]"
                        />
                        <span className="truncate">{term}</span>
                      </span>
                      <span className="shrink-0 font-outfit text-xs font-extrabold text-[var(--landing-ink-soft)]">
                        <span aria-hidden="true" className="tabular-nums">
                          {t("mentionedShort", { count })}
                        </span>
                        <span className="sr-only">
                          {t("mentionedLong", { count })}
                        </span>
                      </span>
                    </li>
                  ))}
                </ol>
              ) : null}

              {result.covered.length ? (
                <details className="mt-8 rounded-2xl border border-[var(--landing-line)] bg-[var(--landing-paper)] p-4">
                  <summary className="cursor-pointer rounded-lg font-outfit text-xs font-extrabold uppercase tracking-[0.14em] text-[var(--landing-ink-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--landing-primary-dark)] focus-visible:ring-offset-2">
                    {t("alreadyCoveredCount", { count: result.covered.length })}
                  </summary>
                  <ul className="mt-4 flex flex-wrap gap-2">
                    {result.covered.map(({ term }) => (
                      <li
                        key={term}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--landing-line)] px-3 py-1.5 text-xs font-bold text-[var(--landing-ink-soft)]"
                      >
                        <CheckIcon
                          size={12}
                          aria-hidden="true"
                          className="text-[var(--landing-success)]"
                        />
                        {term}
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </>
          ) : matchMode ? (
            <>
              <div className={`${RESULT_CARD} flex flex-col items-start gap-6 sm:flex-row sm:items-center`}>
                <ToolScoreRing
                  value={result.score}
                  label={t("scoreLabel", { value: result.score })}
                  unit={t("scoreUnit")}
                />
                <div>
                  <p className="font-outfit text-xl font-extrabold text-[var(--landing-ink)]">
                    {result.score >= 75
                      ? t("scoreStrong")
                      : result.score >= 50
                        ? t("scorePartial")
                        : t("scoreWeak")}
                  </p>
                  <p className="mt-2 max-w-lg text-sm leading-7 text-[var(--landing-ink-soft)]">
                    {result.missing.length
                      ? t("matchMissingBody", { covered: result.terms.length - result.missing.length, total: result.terms.length })
                      : t("matchNoneBody")}
                  </p>
                </div>
              </div>
              {topCta}

              {result.missing.length ? (
                <section className={`mt-5 ${RESULT_CARD}`}>
                  <div className="flex items-center justify-between gap-3">
                    <h3 className={CARD_HEADING}>{t("missingHeading")}</h3>
                    <CopyButton tool={tool} text={result.missing.map(({ term }) => term).join(", ")} />
                  </div>
                  <ul className="mt-4 flex flex-wrap gap-2">
                    {result.missing.map(({ term }, i) => (
                      <li
                        key={term}
                        style={revealDelay(i)}
                        className="tool-reveal inline-flex items-center gap-1.5 rounded-full border border-[oklch(0.62_0.19_24_/_0.3)] bg-[oklch(0.62_0.19_24_/_0.07)] px-3 py-1.5 text-xs font-bold text-[var(--landing-ink)]"
                      >
                        <XIcon
                          size={12}
                          aria-hidden="true"
                          className="text-[var(--landing-coral)]"
                        />
                        {term}
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              {/* The same breakdown as the job match checker. Skills and
                  experience only show when the posting gives something to
                  read, so a 0 never stands in for "not mentioned". */}
              <section className={`mt-5 ${RESULT_CARD}`}>
                <h3 className={CARD_HEADING}>{t("breakdownHeading")}</h3>
                <div className="mt-4 grid gap-5">
                  <ToolMatchBar label={t("barKeywords")} value={result.score} index={0} />
                  {result.detail.skills.strong.length + result.detail.skills.missing.length ? (
                    <ToolMatchBar label={t("barSkills")} value={result.detail.skills.score} index={1} />
                  ) : null}
                  {result.detail.experience.requiredYears || result.detail.experience.jobLevel ? (
                    <ToolMatchBar label={t("barExperience")} value={result.detail.experience.score} index={2} />
                  ) : null}
                </div>
              </section>

              {improvementLines(result.detail, t).length ? (
                <section className={`mt-5 ${RESULT_CARD}`}>
                  <h3 className={CARD_HEADING}>{t("improveHeading")}</h3>
                  <ol className="mt-2 flex flex-col">
                    {improvementLines(result.detail, t).map((line, i) => (
                      <li
                        key={line}
                        style={revealDelay(i)}
                        className="tool-reveal flex items-start gap-4 border-b border-[var(--landing-line)] py-3.5 last:border-b-0 last:pb-0"
                      >
                        <span className="pt-0.5 font-outfit text-sm font-extrabold tabular-nums text-[var(--landing-accent)]">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <span className="text-sm leading-6 text-[var(--landing-ink)]">{line}</span>
                      </li>
                    ))}
                  </ol>
                </section>
              ) : null}

              {result.terms.length > result.missing.length ? (
                <section className={`mt-5 ${RESULT_CARD}`}>
                  <h3 className={CARD_HEADING}>{t("coveredHeading")}</h3>
                  <ul className="mt-4 flex flex-wrap gap-2">
                    {result.terms
                      .filter((item) => item.present)
                      .map(({ term }, i) => (
                        <li
                          key={term}
                          style={revealDelay(i)}
                          className="tool-reveal inline-flex items-center gap-1.5 rounded-full border border-[oklch(0.56_0.13_150_/_0.32)] bg-[oklch(0.56_0.13_150_/_0.08)] px-3 py-1.5 text-xs font-bold text-[var(--landing-ink)]"
                        >
                          <CheckIcon
                            size={12}
                            aria-hidden="true"
                            className="text-[var(--landing-success)]"
                          />
                          {term}
                        </li>
                      ))}
                  </ul>
                </section>
              ) : null}
            </>
          ) : (
            <>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="font-outfit text-lg font-extrabold text-[var(--landing-ink)]">
                    {t("keywordsTitle", { count: result.terms.length })}
                  </p>
                  <p className="mt-2 max-w-2xl text-sm leading-7 text-[var(--landing-ink-soft)]">
                    {t("keywordsBody")}
                  </p>
                </div>
                <CopyButton tool={tool} text={result.terms.map(({ term }) => term).join(", ")} />
              </div>
              <ol className="mt-6 grid gap-2 sm:grid-cols-2">
                {result.terms.map(({ term }, i) => (
                  <li
                    key={term}
                    style={revealDelay(i)}
                    className="tool-reveal flex items-center gap-3 rounded-xl border border-[var(--landing-line)] bg-[var(--landing-paper)] px-4 py-2.5"
                  >
                    <span className="font-outfit text-xs font-extrabold tabular-nums text-[var(--landing-ink-soft)]">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className="text-sm font-semibold text-[var(--landing-ink)]">
                      {term}
                    </span>
                  </li>
                ))}
              </ol>
            </>
          )}

          {/* Same next step as the score ending. Catches people who scrolled
              the keyword lists before deciding. One label everywhere. */}
          <div className="mt-9 flex flex-col gap-4 rounded-2xl border border-[var(--landing-accent-line)] bg-[var(--landing-accent-soft)] p-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-outfit text-base font-extrabold text-[var(--landing-ink)]">
                {t(`${ctaKey}.title`)}
              </p>
              <p className="mt-1.5 max-w-lg text-sm leading-6 text-[var(--landing-ink-soft)]">
                {t(`${ctaKey}.body`)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleTailorHandoff("bottom")}
              className="landing-primary-btn group w-full min-h-11 shrink-0 font-outfit text-sm sm:w-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--landing-primary-dark)] focus-visible:ring-offset-2"
            >
              {nextCtaLabel}
              <ArrowRightIcon
                size={16}
                aria-hidden="true"
                className="transition-transform duration-200 group-hover:translate-x-0.5"
              />
            </button>
          </div>

          {/* The tailor is the one next step. The emailed copy is a quieter
              option underneath it, not a second ending above it. */}
          {gapsMode ? (
            <LeadEmailCapture
              score={result.score}
              missingKeywordCount={result.missing.length}
            />
          ) : null}

          {/* The ATS score ends on one step: sign in and tailor. Other modes
              keep a quiet way to run the next posting. The step rail still
              goes back to "Add job" on the ATS checker. */}
          {matchMode ? null : (
            <div className="mt-6 flex justify-center">
              <ToolStepBack
                label={needsCv ? "Check another job" : "Try another posting"}
                onClick={() => {
                  goStep(needsCv ? 2 : 1);
                }}
              />
            </div>
          )}
        </div>
      ) : null}
    </ToolShell>
  );
}
