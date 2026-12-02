"use client";

// Questions to ask the interviewer, used by /questions-to-ask-interviewer.
// Job only: paste the posting, get questions with the sentence behind each.
// lib/interviewer-questions.js does the reading.

import { useEffect, useMemo, useState } from "react";
import { QuotesIcon } from "@phosphor-icons/react";

import HandoffCta from "@/components/tools/HandoffCta";
import ToolShell, { ToolStepActions, ToolStepBack } from "@/components/tools/ToolShell";
import { JOB_ONLY_STEPS } from "@/components/tools/ToolStepper";
import {
  CopyButton,
  JOB_IS_LINK,
  TOOL_PRIVACY,
  ToolProgress,
  ToolSubmitButton,
  useToolRun,
} from "@/components/tools/tool-run";
import { revealDelay, wordCount } from "@/components/tools/reveal";
import { generateInterviewerQuestions } from "@/lib/interviewer-questions";
import { isLinkOnly } from "@/lib/ats-detect";
import { trackEvent } from "@/lib/analytics";

const KIND_LABEL = {
  role: "About the role",
  skill: "From the skills they list",
  posting: "From the posting",
  close: "To close",
};

export default function InterviewerQuestionsGenerator() {
  const [jobText, setJobText] = useState("");
  const { running, ran, start, reset } = useToolRun("interviewer_questions");
  const [currentYear] = useState(() => new Date().getFullYear());

  const jobIsLink = isLinkOnly(jobText);
  const jobTooShort = jobText.trim().length < 40 || jobIsLink;

  const result = useMemo(() => {
    if (!ran || jobTooShort) return null;
    return generateInterviewerQuestions(jobText, currentYear);
  }, [ran, jobText, jobTooShort, currentYear]);

  useEffect(() => {
    if (!result) return;
    trackEvent("interviewer_questions_generated", { questions: result.questions.length });
  }, [result]);

  return (
    <ToolShell steps={JOB_ONLY_STEPS} current={result ? 2 : 1} onStepSelect={(n) => n === 1 && reset()}>
      {!result && !running ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!jobTooShort) start();
          }}
          className="mx-auto flex w-full max-w-xl flex-col gap-5"
        >
          <div className="flex flex-col gap-2">
            <label
              htmlFor="asker-job-text"
              className="font-outfit text-sm font-extrabold text-[var(--landing-ink)]"
            >
              Job description
            </label>
            <textarea
              id="asker-job-text"
              value={jobText}
              onChange={(e) => {
                setJobText(e.target.value);
                reset();
              }}
              rows={12}
              placeholder="Paste the full text of the job posting here."
              className="w-full resize-y rounded-2xl border border-[var(--landing-line)] bg-[var(--landing-paper)] p-4 font-sans text-sm leading-6 text-[var(--landing-ink)] outline-none transition-colors placeholder:text-[var(--landing-ink-soft)] focus:border-[var(--landing-accent)]"
            />
          </div>
          <ToolStepActions
            hint={
              jobIsLink
                ? JOB_IS_LINK
                : jobTooShort
                  ? "Paste the full job posting to continue."
                  : TOOL_PRIVACY
            }
          >
            <ToolSubmitButton
              label="Get my questions"
              busyLabel="Reading the posting"
              running={running}
              disabled={jobTooShort}
            />
          </ToolStepActions>
        </form>
      ) : null}

      {!result && running ? (
        <div className="mx-auto w-full max-w-xl">
          <ToolProgress
            message="Reading the posting"
            detail={`${wordCount(jobText)} words in the posting`}
            lines={4}
          />
        </div>
      ) : null}

      {result ? (
        <div className="landing-rise mx-auto w-full max-w-2xl">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="font-outfit text-lg font-extrabold text-[var(--landing-ink)]">
                {result.questions.length} questions to ask about{" "}
                <span className="text-[var(--landing-primary-dark)]">{result.title ?? "this job"}</span>
              </p>
              <p className="mt-2 max-w-2xl text-sm leading-7 text-[var(--landing-ink-soft)]">
                Pick two or three. Each question from the posting shows the line that raised it.
              </p>
            </div>
            <CopyButton
              tool="interviewer_questions"
              label="Copy all"
              message="Questions copied"
              ariaLabel="Copy all questions"
              text={result.questions.map((q) => q.q).join("\n")}
            />
          </div>

          <ol className="mt-6 flex flex-col gap-3">
            {result.questions.map((q, i) => (
              <li
                key={q.id}
                style={revealDelay(i, 120)}
                className="tool-reveal flex flex-col gap-2 rounded-2xl border border-[var(--landing-line)] bg-[var(--landing-paper)] p-5"
              >
                <p className="font-outfit text-xs font-extrabold uppercase tracking-[0.14em] text-[var(--landing-ink-soft)]">
                  {KIND_LABEL[q.kind]}
                </p>
                <p className="text-base font-bold leading-7 text-[var(--landing-ink)]">{q.q}</p>
                {q.source ? (
                  <p className="flex gap-2 rounded-xl bg-[var(--landing-accent-soft)] px-3 py-2 text-sm leading-6 text-[var(--landing-ink)]">
                    <QuotesIcon
                      size={14}
                      weight="fill"
                      aria-hidden="true"
                      className="mt-1.25 shrink-0 text-[var(--landing-accent)]"
                    />
                    <span>{q.source}</span>
                  </p>
                ) : null}
              </li>
            ))}
          </ol>

          <HandoffCta
            title="Applying to more jobs like this one?"
            body="Sign up free and FitMyCV tailors your CV to this posting, or the next one, using only your real experience."
            label="Tailor my CV to this job"
            source="interviewer_questions"
            jobText={jobText}
          />

          <div className="mt-6 flex justify-center">
            <ToolStepBack
              label="Try another job"
              onClick={() => {
                setJobText("");
                reset();
              }}
            />
          </div>
        </div>
      ) : null}
    </ToolShell>
  );
}
