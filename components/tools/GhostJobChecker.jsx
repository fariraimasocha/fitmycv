"use client";

// Ghost job checker, used by /ghost-job-checker. Takes a job link or the
// pasted posting. A link goes through /api/tools/job-save (the same scrape as
// the posting saver), which also asks the employer's own board if the job is
// still open. Pasted text is read in the browser. lib/ghost-job.js does the
// check.

import { useEffect, useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  CheckCircleIcon,
  QuotesIcon,
  WarningCircleIcon,
  WarningIcon,
} from "@phosphor-icons/react";

import HandoffCta from "@/components/tools/HandoffCta";
import ToolShell, { ToolStepActions, ToolStepBack } from "@/components/tools/ToolShell";
import { JOB_ONLY_STEPS } from "@/components/tools/ToolStepper";
import { ToolProgress, ToolSubmitButton } from "@/components/tools/tool-run";
import { revealDelay } from "@/components/tools/reveal";
import { fetchPosting } from "@/components/tools/JobPostingSaver";
import { checkGhostJob } from "@/lib/ghost-job";
import { isLinkOnly } from "@/lib/ats-detect";
import { trackEvent } from "@/lib/analytics";

const LEVEL = {
  red: {
    Icon: WarningCircleIcon,
    card: "border-[oklch(0.62_0.19_24_/_0.3)] bg-[oklch(0.62_0.19_24_/_0.05)]",
    icon: "text-[var(--landing-coral)]",
  },
  amber: {
    Icon: WarningIcon,
    card: "border-[var(--landing-line)] bg-[var(--landing-paper)]",
    icon: "text-[var(--landing-ink-soft)]",
  },
  green: {
    Icon: CheckCircleIcon,
    card: "border-[var(--landing-line)] bg-[var(--landing-paper)]",
    icon: "text-[var(--landing-success)]",
  },
};

export default function GhostJobChecker() {
  const [value, setValue] = useState("");
  const [jobText, setJobText] = useState("");
  const [board, setBoard] = useState(null);
  const [now] = useState(() => Date.now());
  const scrape = useMutation({
    mutationFn: fetchPosting,
    onSuccess: (data) => {
      setBoard(data.board ?? null);
      setJobText(data.text);
    },
    onError: () => trackEvent("tool_error", { tool: "ghost_job" }),
  });

  const isLink = isLinkOnly(value);
  const tooShort = !isLink && value.trim().length < 40;
  const result = useMemo(() => (jobText ? checkGhostJob(jobText, now, board) : null), [jobText, now, board]);

  useEffect(() => {
    if (!result) return;
    trackEvent("ghost_job_checked", {
      verdict: result.verdict.level,
      closed: result.closed,
      signals: result.signals.map((s) => s.id).join(","),
    });
  }, [result]);

  const restart = () => {
    setValue("");
    setJobText("");
    setBoard(null);
    scrape.reset();
  };

  return (
    <ToolShell steps={JOB_ONLY_STEPS} current={result ? 2 : 1} onStepSelect={(n) => n === 1 && restart()}>
      {!result && !scrape.isPending ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (tooShort) return;
            trackEvent("tool_run", { tool: "ghost_job", link: isLink });
            if (isLink) scrape.mutate(value.trim());
            else {
              setBoard(null);
              setJobText(value);
            }
          }}
          className="mx-auto flex w-full max-w-xl flex-col gap-5"
        >
          <div className="flex flex-col gap-2">
            <label
              htmlFor="ghost-job-input"
              className="font-outfit text-sm font-extrabold text-[var(--landing-ink)]"
            >
              Job link or posting
            </label>
            <textarea
              id="ghost-job-input"
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                scrape.reset();
              }}
              rows={isLink ? 2 : 8}
              placeholder="Paste the job link, or the full text of the posting."
              className="w-full resize-y rounded-2xl border border-[var(--landing-line)] bg-[var(--landing-paper)] p-4 font-sans text-sm leading-6 text-[var(--landing-ink)] outline-none transition-colors placeholder:text-[var(--landing-ink-soft)] focus:border-[var(--landing-accent)]"
            />
          </div>
          <ToolStepActions
            hint={
              scrape.isError
                ? `${scrape.error.message} You can also paste the posting text instead.`
                : tooShort
                  ? "Paste a job link or the full posting to continue."
                  : isLink
                    ? "We open the page once to read it, and check the employer's job board when we can. Nothing is saved."
                    : "Read in this tab. Nothing is uploaded."
            }
          >
            <ToolSubmitButton
              label="Check this job"
              busyLabel="Opening the posting"
              running={false}
              disabled={tooShort}
            />
          </ToolStepActions>
        </form>
      ) : null}

      {scrape.isPending ? (
        <div className="mx-auto w-full max-w-xl">
          <ToolProgress message="Opening the posting" detail="Reading the page for dates and closing notes, and checking the employer's job board" lines={3} />
        </div>
      ) : null}

      {result ? (
        <div className="landing-rise mx-auto w-full max-w-2xl">
          <p
            className={`inline-flex rounded-full px-3 py-1 font-outfit text-xs font-extrabold ${
              result.verdict.level === "green"
                ? "peak-glow bg-[var(--landing-success-soft)] text-[var(--landing-success)]"
                : "bg-[var(--landing-paper-strong)] text-[var(--landing-ink-soft)]"
            }`}
          >
            {result.verdict.label}
          </p>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-[var(--landing-ink-soft)]">
            These are signs, not proof either way. If in doubt, find the same job on the
            company&apos;s own careers page.
          </p>

          <ol className="mt-6 flex flex-col gap-3">
            {result.signals.map((s, i) => {
              const { Icon, card, icon } = LEVEL[s.level];
              return (
                <li
                  key={s.id}
                  style={revealDelay(i, 120)}
                  className={`tool-reveal flex flex-col gap-2 rounded-2xl border p-5 ${card}`}
                >
                  <p className="inline-flex items-center gap-2 text-base font-bold leading-7 text-[var(--landing-ink)]">
                    <Icon size={18} weight="fill" aria-hidden="true" className={icon} />
                    {s.title}
                  </p>
                  <p className="text-sm leading-6 text-[var(--landing-ink-soft)]">{s.detail}</p>
                  {s.source ? (
                    <p className="flex gap-2 rounded-xl bg-[var(--landing-accent-soft)] px-3 py-2 text-sm leading-6 text-[var(--landing-ink)]">
                      <QuotesIcon size={14} weight="fill" aria-hidden="true" className="mt-1.25 shrink-0 text-[var(--landing-accent)]" />
                      <span>{s.source}</span>
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ol>

          {result.closed ? (
            <HandoffCta
              title="This one looks closed"
              body="Upload your CV once. Sign up free and FitMyCV tailors it to the next job you find, from just the link."
              label="Get ready for the next one"
              source="ghost_job"
              track={{ verdict: result.verdict.level, closed: true }}
            />
          ) : (
            <HandoffCta
              title={result.verdict.level === "green" ? "This one looks live. Apply while it is fresh." : "Still want to apply?"}
              body="Sign up free and FitMyCV tailors your CV to this posting, using only your real experience."
              label="Tailor my CV to this job"
              source="ghost_job"
              jobText={jobText}
              track={{ verdict: result.verdict.level, closed: false }}
            />
          )}

          <div className="mt-6 flex justify-center">
            <ToolStepBack label="Check another job" onClick={restart} />
          </div>
        </div>
      ) : null}
    </ToolShell>
  );
}
