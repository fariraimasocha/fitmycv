"use client";

// "Tell me about yourself" answer builder, used by
// /tell-me-about-yourself-answer. Same two steps as the interview questions
// tool: CV, then posting. lib/intro-answer.js writes the draft from both.

import { useEffect, useMemo, useState } from "react";

import ResumeFileField from "@/components/tools/ResumeFileField";
import HandoffCta from "@/components/tools/HandoffCta";
import ToolShell, { ToolStepActions, ToolStepBack } from "@/components/tools/ToolShell";
import { CV_JOB_STEPS } from "@/components/tools/ToolStepper";
import {
  CopyButton,
  JOB_IS_LINK,
  TOOL_PRIVACY,
  ToolProgress,
  ToolSubmitButton,
  useToolRun,
} from "@/components/tools/tool-run";
import { cvJobDetail, revealDelay } from "@/components/tools/reveal";
import { buildIntroAnswer } from "@/lib/intro-answer";
import { isLinkOnly } from "@/lib/ats-detect";
import { trackEvent } from "@/lib/analytics";

const isSlot = (text) => text.startsWith("[");

function Part({ label, text, index }) {
  return (
    <li
      style={revealDelay(index, 150)}
      className="tool-reveal flex flex-col gap-1.5 rounded-2xl border border-[var(--landing-line)] bg-[var(--landing-paper)] p-5"
    >
      {label ? (
        <p className="font-outfit text-xs font-extrabold uppercase tracking-[0.14em] text-[var(--landing-ink-soft)]">
          {label}
        </p>
      ) : null}
      <p
        className={
          isSlot(text)
            ? "rounded-xl bg-[var(--landing-paper-strong)] px-3 py-2 text-sm leading-6 text-[var(--landing-ink-soft)]"
            : "text-base leading-7 text-[var(--landing-ink)]"
        }
      >
        {text}
      </p>
    </li>
  );
}

export default function IntroAnswerGenerator() {
  const [step, setStep] = useState(1);
  const [jobText, setJobText] = useState("");
  const [resumeText, setResumeText] = useState("");
  const [cvBusy, setCvBusy] = useState(false);
  const { running, ran, start, reset } = useToolRun("intro_answer");
  const [currentYear] = useState(() => new Date().getFullYear());

  const jobIsLink = isLinkOnly(jobText);
  const jobTooShort = jobText.trim().length < 40 || jobIsLink;
  const resumeTooShort = resumeText.trim().length < 40;

  const result = useMemo(() => {
    if (!ran || jobTooShort || resumeTooShort) return null;
    return buildIntroAnswer(jobText, resumeText, currentYear);
  }, [ran, jobText, resumeText, jobTooShort, resumeTooShort, currentYear]);

  useEffect(() => {
    if (!result) return;
    trackEvent("intro_answer_generated", { slots: result.slots, gaps: result.gaps.length });
  }, [result]);

  const goStep = (n) => {
    if (n < 3) reset();
    setStep(n);
  };

  return (
    <ToolShell steps={CV_JOB_STEPS} current={result ? 3 : step} onStepSelect={goStep}>
      {!result && step === 1 ? (
        <div className="mx-auto w-full max-w-xl">
          <ResumeFileField
            id="intro-resume-text"
            variant="hero"
            hideLabel
            value={resumeText}
            onChange={(text) => {
              setResumeText(text);
              reset();
            }}
            onBusyChange={setCvBusy}
            onReady={(text) => {
              if (text.trim().length >= 40) setStep(2);
            }}
          />
          {!resumeTooShort && !cvBusy ? (
            <ToolStepActions hint={TOOL_PRIVACY}>
              <ToolSubmitButton
                label="Continue"
                busyLabel="Reading your CV"
                running={false}
                disabled={false}
                onClick={() => setStep(2)}
                type="button"
              />
            </ToolStepActions>
          ) : null}
        </div>
      ) : null}

      {!result && step === 2 && !running ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (jobTooShort || resumeTooShort || cvBusy) return;
            start();
          }}
          className="mx-auto flex w-full max-w-xl flex-col gap-5"
        >
          <div className="flex flex-col gap-2">
            <label
              htmlFor="intro-job-text"
              className="font-outfit text-sm font-extrabold text-[var(--landing-ink)]"
            >
              Job description
            </label>
            <textarea
              id="intro-job-text"
              value={jobText}
              onChange={(e) => {
                setJobText(e.target.value);
                reset();
              }}
              rows={12}
              autoFocus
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
              label="Write my answer"
              busyLabel="Reading the posting"
              running={running}
              disabled={jobTooShort || resumeTooShort || cvBusy}
            />
            <ToolStepBack label="Back to resume" onClick={() => goStep(1)} />
          </ToolStepActions>
        </form>
      ) : null}

      {!result && step === 2 && running ? (
        <div className="mx-auto w-full max-w-xl">
          <ToolProgress message="Reading the posting" detail={cvJobDetail(resumeText, jobText)} lines={4} />
        </div>
      ) : null}

      {result ? (
        <div className="landing-rise mx-auto w-full max-w-2xl">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="font-outfit text-lg font-extrabold text-[var(--landing-ink)]">
                Your answer for{" "}
                <span className="text-[var(--landing-primary-dark)]">{result.title ?? "this job"}</span>
              </p>
              <p className="mt-2 max-w-2xl text-sm leading-7 text-[var(--landing-ink-soft)]">
                Present, past, future. Every fact comes from your CV.
                {result.slots ? " Fill the grey boxes in your own words." : ""}
              </p>
            </div>
            <CopyButton
              tool="intro_answer"
              label="Copy answer"
              message="Answer copied"
              ariaLabel="Copy the tell me about yourself answer"
              text={result.intro.map((part) => part.text).join(" ")}
            />
          </div>

          <ol className="mt-6 flex flex-col gap-3">
            {result.intro.map((part, i) => (
              <Part key={part.id} label={part.label} text={part.text} index={i} />
            ))}
          </ol>

          <p className="mt-8 font-outfit text-base font-extrabold text-[var(--landing-ink)]">
            Why do you want this job?
          </p>
          <ol className="mt-3 flex flex-col gap-3">
            {result.why.map((line, i) => (
              <Part key={line} text={line} index={i + 3} />
            ))}
          </ol>

          <HandoffCta
            title={
              result.gaps.length
                ? `The posting also asks for ${result.gaps.join(", ")}`
                : "Your CV backs up this answer"
            }
            body={
              result.gaps.length
                ? "Your CV never mentions them. Sign up free and FitMyCV tailors your CV to this posting, using only your real experience."
                : "Make the CV say the same thing before they read it. Sign up free and FitMyCV tailors it to this posting."
            }
            label="Tailor my CV to this job"
            source="intro_answer"
            jobText={jobText}
            cvText={resumeText}
            track={{ gaps: result.gaps.length }}
          />

          <div className="mt-6 flex justify-center">
            <ToolStepBack
              label="Try another job"
              onClick={() => {
                setJobText("");
                goStep(2);
              }}
            />
          </div>
        </div>
      ) : null}
    </ToolShell>
  );
}
