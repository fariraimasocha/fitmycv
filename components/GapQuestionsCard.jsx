"use client";

import { useId, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowsClockwiseIcon, CheckCircleIcon, SpinnerGapIcon } from "@phosphor-icons/react";
import { DashboardPanelHeader } from "@/components/dashboard";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { trackEvent } from "@/lib/analytics";
import { gapTerms, MAX_LINE_CHARS, MIN_LINE_CHARS } from "@/lib/cv-confirm";
import { requestJson } from "@/lib/request-json";

const FIELD =
  "h-control w-full min-w-0 rounded-md border border-input bg-transparent px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:text-sm";

/**
 * Tailoring leaves out what the CV gives no ground for. This asks about those
 * things instead of dropping them in silence. A yes is saved to the reference
 * CV, so it is there for every later CV.
 */
export default function GapQuestionsCard({
  referenceCV,
  jobData,
  confirmations,
  onAnswered,
  // True once a yes is saved that the CV on the page was not tailored with.
  answersWaiting = false,
  onRetailor,
  retailoring = false,
}) {
  const t = useTranslations("tailor.gaps");
  const formId = useId();
  const [openTerm, setOpenTerm] = useState(null);
  const [workIndex, setWorkIndex] = useState("");
  const [line, setLine] = useState("");

  const terms = useMemo(
    () => gapTerms(referenceCV, jobData, confirmations),
    [referenceCV, jobData, confirmations],
  );

  const answer = useMutation({
    mutationFn: (body) => requestJson("/api/resume/confirm", { method: "POST", body }),
    onSuccess: (cv, body) => {
      setOpenTerm(null);
      setWorkIndex("");
      setLine("");
      trackEvent("gap_question_answered", { answer: body.answer, with_line: Boolean(body.line) });
      toast.success(t(body.answer === "yes" ? "saved" : "savedNo", { term: body.term }));
      onAnswered?.(cv, body.answer);
    },
    onError: () => toast.error(t("error")),
  });

  if (!terms.length && !answersWaiting) return null;

  const roles = referenceCV?.work ?? [];
  const picked = workIndex !== "";
  const lineReady = !picked || line.trim().length >= MIN_LINE_CHARS;

  return (
    <section className="dashboard-card rounded-lg" aria-live="polite">
      {terms.length > 0 && (
        <>
          <div className="dashboard-card-pad border-b border-[var(--landing-line)]">
            <DashboardPanelHeader title={t("title")} description={t("description")} />
          </div>
          <ul className="divide-y divide-[var(--landing-line)]">
            {terms.map((term) => (
              <li key={term} className="dashboard-card-pad flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 flex-1 text-sm font-medium text-foreground">{term}</span>
                  <button
                    type="button"
                    className="dashboard-secondary-btn dashboard-secondary-btn-sm"
                    aria-expanded={openTerm === term}
                    disabled={answer.isPending}
                    onClick={() => {
                      setOpenTerm(openTerm === term ? null : term);
                      setWorkIndex("");
                      setLine("");
                    }}
                  >
                    {t("yes")}
                  </button>
                  <button
                    type="button"
                    className="dashboard-secondary-btn dashboard-secondary-btn-sm"
                    disabled={answer.isPending}
                    onClick={() => answer.mutate({ term, answer: "no" })}
                  >
                    {t("no")}
                  </button>
                </div>

                {openTerm === term && (
                  <form
                    className="flex flex-col gap-3 rounded-md border border-[var(--landing-line)] bg-[var(--landing-paper-soft)] p-3"
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (!lineReady) return;
                      answer.mutate({
                        term,
                        answer: "yes",
                        workIndex: picked ? Number(workIndex) : null,
                        line: picked ? line : "",
                      });
                    }}
                  >
                    <div className="flex flex-col gap-2">
                      <Label htmlFor={`${formId}-role`}>{t("roleLabel")}</Label>
                      <select
                        id={`${formId}-role`}
                        className={FIELD}
                        value={workIndex}
                        onChange={(event) => setWorkIndex(event.target.value)}
                      >
                        <option value="">{t("noRole")}</option>
                        {roles.map((role, i) => (
                          <option key={i} value={i}>
                            {[role.position, role.company].filter(Boolean).join(", ")}
                          </option>
                        ))}
                      </select>
                    </div>
                    {picked && (
                      <div className="flex flex-col gap-2">
                        <Label htmlFor={`${formId}-line`}>{t("lineLabel")}</Label>
                        <Input
                          id={`${formId}-line`}
                          value={line}
                          maxLength={MAX_LINE_CHARS}
                          onChange={(event) => setLine(event.target.value)}
                          aria-describedby={`${formId}-hint`}
                          autoFocus
                        />
                      </div>
                    )}
                    <p id={`${formId}-hint`} className="text-xs leading-5 text-muted-foreground">
                      {t("honest")}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="submit"
                        className="dashboard-primary-btn dashboard-primary-btn-sm"
                        disabled={!lineReady || answer.isPending}
                        aria-busy={answer.isPending}
                      >
                        {answer.isPending && <SpinnerGapIcon size={16} className="animate-spin" aria-hidden="true" />}
                        {t("save")}
                      </button>
                      <button
                        type="button"
                        className="dashboard-secondary-btn dashboard-secondary-btn-sm"
                        onClick={() => setOpenTerm(null)}
                      >
                        {t("cancel")}
                      </button>
                    </div>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      {answersWaiting && (
        <div
          className={
            terms.length
              ? "dashboard-card-pad flex flex-col gap-3 border-t border-[var(--landing-line)]"
              : "dashboard-card-pad flex flex-col gap-3"
          }
        >
          <p className="flex items-center gap-2 text-sm font-medium text-foreground">
            <CheckCircleIcon size={18} weight="fill" className="shrink-0 text-[var(--landing-success)]" aria-hidden="true" />
            {t("waitingTitle")}
          </p>
          {onRetailor && (
            <>
              <p className="text-sm leading-6 text-[var(--landing-ink-soft)]">{t("waitingNote")}</p>
              <button
                type="button"
                className="dashboard-primary-btn dashboard-primary-btn-sm self-start"
                onClick={onRetailor}
                disabled={retailoring}
                aria-busy={retailoring}
              >
                {retailoring ? (
                  <SpinnerGapIcon size={16} className="animate-spin" aria-hidden="true" />
                ) : (
                  <ArrowsClockwiseIcon size={16} aria-hidden="true" />
                )}
                {t("retailor")}
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );
}
