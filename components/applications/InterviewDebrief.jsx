"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTranslations } from "next-intl";
import { ArrowRightIcon, CheckCircleIcon, PlusIcon, SpinnerGapIcon, XIcon } from "@phosphor-icons/react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MAX_DEBRIEF_CHARS, MAX_DEBRIEF_ROWS, MAX_QUESTION_CHARS } from "@/lib/debrief";
import { requestJson } from "@/lib/request-json";

const EMPTY_ROW = { question: "", answer: "", change: "" };
const FIELDS = ["question", "answer", "change"];
const hasText = (rows) => rows.some((row) => FIELDS.some((field) => row[field].trim()));

// The draft is kept in the browser so closing the sheet mid-debrief loses nothing.
const draftKey = (id) => `fitmycv:debrief:${id}`;

function readDraft(id) {
  try {
    const rows = JSON.parse(window.localStorage.getItem(draftKey(id)) || "null");
    if (!Array.isArray(rows) || rows.length === 0) return [EMPTY_ROW];
    return rows.slice(0, MAX_DEBRIEF_ROWS).map((row) => ({
      question: typeof row?.question === "string" ? row.question : "",
      answer: typeof row?.answer === "string" ? row.answer : "",
      change: typeof row?.change === "string" ? row.change : "",
    }));
  } catch {
    return [EMPTY_ROW];
  }
}

function writeDraft(id, rows) {
  try {
    if (hasText(rows)) window.localStorage.setItem(draftKey(id), JSON.stringify(rows));
    else window.localStorage.removeItem(draftKey(id));
  } catch {
    // Private mode or a full disk. The form still works for this visit.
  }
}

/**
 * After a real interview: what was asked, what you said, what you would
 * change. Each question is saved as a story in the story bank.
 */
export function InterviewDebrief({ application }) {
  const t = useTranslations("dashboard.appComponents.debrief");
  const queryClient = useQueryClient();
  const formId = useId();
  const id = application._id;
  const [rows, setRowsState] = useState(() => readDraft(id));
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(0);

  const setRows = (next) => {
    setRowsState(next);
    writeDraft(id, next);
  };
  const setField = (index, field) => (event) =>
    setRows(rows.map((row, i) => (i === index ? { ...row, [field]: event.target.value } : row)));

  const save = useMutation({
    mutationFn: () => requestJson(`/api/applications/${id}/debrief`, { method: "POST", body: { questions: rows } }),
    onSuccess: (data) => {
      setSaved(data?.saved ?? 0);
      setRows([EMPTY_ROW]);
      setOpen(false);
      queryClient.invalidateQueries({ queryKey: ["applications"] });
      queryClient.invalidateQueries({ queryKey: ["story-bank"] });
      toast.success(t("saved"));
    },
    onError: (error) => toast.error(error.message),
  });

  const canSave = rows.some((row) => row.question.trim()) && !save.isPending;
  const full = rows.length >= MAX_DEBRIEF_ROWS;

  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-outfit text-sm font-semibold text-foreground">{t("title")}</h3>
      <p className="text-sm leading-6 text-muted-foreground">{t("intro")}</p>

      {saved > 0 && !open && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-control border border-line bg-[var(--landing-success-soft)] p-3 text-sm text-foreground"
        >
          <CheckCircleIcon size={16} weight="fill" className="shrink-0 text-[var(--landing-success)]" aria-hidden="true" />
          <span className="min-w-0 flex-1 tabular-nums">{t("savedNote", { count: saved })}</span>
          <Link
            href="/dashboard/story-bank"
            className="inline-flex items-center gap-1 font-medium text-[var(--landing-accent-dark)] hover:underline"
          >
            {t("openStoryBank")}
            <ArrowRightIcon size={14} className="rtl:-scale-x-100" aria-hidden="true" />
          </Link>
        </div>
      )}

      {open ? (
        <form
          className="flex flex-col gap-3 rounded-control border border-line p-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (canSave) save.mutate();
          }}
        >
          {rows.map((row, index) => (
            <fieldset key={index} className="flex flex-col gap-2 border-b border-line pb-3 last:border-b-0 last:pb-0">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor={`${formId}-question-${index}`} className="text-xs">
                  {t("question", { number: index + 1 })}
                </Label>
                {rows.length > 1 && (
                  <button
                    type="button"
                    aria-label={t("removeQuestion", { number: index + 1 })}
                    className="flex size-7 items-center justify-center rounded-control text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                    onClick={() => setRows(rows.filter((_, i) => i !== index))}
                  >
                    <XIcon size={14} aria-hidden="true" />
                  </button>
                )}
              </div>
              <Input
                id={`${formId}-question-${index}`}
                value={row.question}
                maxLength={MAX_QUESTION_CHARS}
                placeholder={t("questionPlaceholder")}
                autoFocus={index === rows.length - 1}
                onChange={setField(index, "question")}
              />
              <Label htmlFor={`${formId}-answer-${index}`} className="text-xs">
                {t("answer")}
              </Label>
              <Textarea
                id={`${formId}-answer-${index}`}
                value={row.answer}
                rows={3}
                maxLength={MAX_DEBRIEF_CHARS}
                onChange={setField(index, "answer")}
              />
              <Label htmlFor={`${formId}-change-${index}`} className="text-xs">
                {t("change")}
              </Label>
              <Textarea
                id={`${formId}-change-${index}`}
                value={row.change}
                rows={2}
                maxLength={MAX_DEBRIEF_CHARS}
                onChange={setField(index, "change")}
              />
            </fieldset>
          ))}

          {full ? (
            <p className="text-xs text-muted-foreground">{t("limit", { max: MAX_DEBRIEF_ROWS })}</p>
          ) : (
            <button
              type="button"
              onClick={() => setRows([...rows, EMPTY_ROW])}
              className="flex items-center gap-2 self-start text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <PlusIcon size={14} aria-hidden="true" />
              {t("addQuestion")}
            </button>
          )}

          <p className="text-xs text-muted-foreground">{t("draftKept")}</p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="dashboard-secondary-btn dashboard-secondary-btn-sm"
              disabled={save.isPending}
              onClick={() => setOpen(false)}
            >
              {t("close")}
            </button>
            <button type="submit" className="dashboard-primary-btn dashboard-primary-btn-sm" disabled={!canSave}>
              {save.isPending ? (
                <>
                  <SpinnerGapIcon size={14} className="animate-spin" aria-hidden="true" />
                  {t("saving")}
                </>
              ) : (
                t("save")
              )}
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="dashboard-secondary-btn dashboard-secondary-btn-sm self-start"
        >
          <PlusIcon size={14} aria-hidden="true" />
          {t(hasText(rows) ? "resume" : saved > 0 ? "startAnother" : "start")}
        </button>
      )}
    </section>
  );
}
