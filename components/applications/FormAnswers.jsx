"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTranslations } from "next-intl";
import {
  ArrowSquareOutIcon,
  CheckCircleIcon,
  CopyIcon,
  PaperPlaneTiltIcon,
  PencilSimpleIcon,
  SparkleIcon,
  SpinnerGapIcon,
} from "@phosphor-icons/react";
import { CheckboxFieldInput } from "@/components/ui/checkbox-field-input";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { requestJson } from "@/lib/request-json";

const NS = "dashboard.appComponents.formAnswers";
const SMALL = "dashboard-secondary-btn dashboard-secondary-btn-sm";
const POLL_MS = 10_000;

const asText = (answer) => (Array.isArray(answer) ? answer.join(", ") : (answer ?? ""));
const isEmpty = (value) => !value || value.length === 0;

// One control per question type. Choices only offer the employer's own options,
// so an answer can always be found on the real form.
function AnswerControl({ id, field, value, onChange, describedBy }) {
  const t = useTranslations(NS);
  const shared = { id, "aria-describedby": describedBy };
  if (field.type === "select" || field.type === "boolean") {
    const options =
      field.type === "boolean" ? [["Yes", t("yes")], ["No", t("no")]] : field.options.map((o) => [o.label, o.label]);
    return (
      <Select value={value || undefined} onValueChange={onChange}>
        <SelectTrigger {...shared} className="h-11 w-full bg-surface-0">
          <SelectValue placeholder={t("choose")} />
        </SelectTrigger>
        <SelectContent position="popper" className="max-h-72 max-w-(--radix-select-trigger-width)">
          {options.map(([option, label], i) => (
            <SelectItem key={`${option}-${i}`} value={option}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }
  if (field.type === "multi") {
    const picked = Array.isArray(value) ? value : [];
    return (
      <div role="group" aria-labelledby={`${id}-label`} className="flex flex-col gap-1">
        {field.options.map((option, i) => (
          <CheckboxFieldInput
            key={option.value}
            id={`${id}-${i}`}
            label={option.label}
            checked={picked.includes(option.label)}
            onCheckedChange={(on) =>
              onChange(on ? [...picked, option.label] : picked.filter((label) => label !== option.label))
            }
          />
        ))}
      </div>
    );
  }
  if (field.type === "textarea") {
    return (
      <Textarea
        {...shared}
        dir="auto"
        rows={3}
        maxLength={5000}
        value={value ?? ""}
        onChange={(event) => onChange(event.target.value)}
        className="bg-surface-0"
      />
    );
  }
  return (
    <Input
      {...shared}
      dir="auto"
      type={field.type === "date" ? "date" : "text"}
      inputMode={field.type === "number" ? "decimal" : undefined}
      maxLength={1000}
      value={value ?? ""}
      onChange={(event) => onChange(event.target.value)}
      className="h-11 bg-surface-0"
    />
  );
}

function Question({ id, field, children }) {
  const label = (
    <>
      {field.label}
      {field.required && <span aria-hidden="true"> *</span>}
    </>
  );
  const className = "text-sm font-medium leading-5 text-foreground";
  return (
    <li className="flex flex-col gap-2">
      {field.type === "multi" || field.type === "file" ? (
        <p id={`${id}-label`} dir="auto" className={className}>{label}</p>
      ) : (
        <label id={`${id}-label`} htmlFor={id} dir="auto" className={className}>{label}</label>
      )}
      {children}
    </li>
  );
}

// Everything only the user can answer, saved together.
function OpenQuestions({ applicationId, fields, save }) {
  const t = useTranslations(NS);
  const [values, setValues] = useState({});
  const filled = fields.filter((field) => !isEmpty(values[field.id]));
  const canAnswer = fields.some((field) => field.type !== "file");

  const submit = (event) => {
    event.preventDefault();
    if (filled.length) save.mutate(filled.map(({ id }) => ({ id, answer: values[id] })));
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <h4 className="text-sm font-semibold text-foreground">
        {t("needsYou", { count: fields.length })}
      </h4>
      <ul className="flex flex-col gap-4">
        {fields.map((field, i) => {
          const id = `form-${applicationId}-open-${i}`;
          return (
            <Question key={field.id} id={id} field={field}>
              {field.type === "file" ? (
                <p className="text-xs leading-5 text-muted-foreground">{t("fileByHand")}</p>
              ) : (
                <AnswerControl
                  id={id}
                  field={field}
                  value={values[field.id]}
                  onChange={(value) => setValues((current) => ({ ...current, [field.id]: value }))}
                />
              )}
            </Question>
          );
        })}
      </ul>
      {canAnswer && <p className="text-xs leading-5 text-muted-foreground">
        {t.rich("reuseNote", {
          link: (chunks) => (
            <Link href="/dashboard/autopilot#saved-answers" className="font-medium text-foreground underline underline-offset-4">
              {chunks}
            </Link>
          ),
        })}
      </p>}
      {canAnswer && <button type="submit" disabled={!filled.length || save.isPending} className={`${SMALL} self-start`}>
        {save.isPending && <SpinnerGapIcon size={14} className="animate-spin" aria-hidden="true" />}
        {t("saveAnswers")}
      </button>}
    </form>
  );
}

// A draft is a suggestion until the user says so.
function Draft({ id, field, save }) {
  const t = useTranslations(NS);
  const [value, setValue] = useState(field.answer);
  return (
    <Question id={id} field={field}>
      <AnswerControl id={id} field={field} value={value} onChange={setValue} describedBy={`${id}-evidence`} />
      <p id={`${id}-evidence`} dir="auto" className="text-xs leading-5 text-muted-foreground">
        {t("evidence", { quote: field.evidence })}
      </p>
      <button
        type="button"
        disabled={isEmpty(value) || save.isPending}
        onClick={() => save.mutate([{ id: field.id, answer: value }])}
        aria-label={t("useAnswerFor", { question: field.label })}
        className={`${SMALL} self-start`}
      >
        <CheckCircleIcon size={14} aria-hidden="true" />
        {t("useAnswer")}
      </button>
    </Question>
  );
}

function AnswerRow({ id, field, save }) {
  const t = useTranslations(NS);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(field.answer);
  const text = field.source === "file" ? t(field.kind === "resume" ? "attachCv" : "attachLetter") : asText(field.answer);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(t("copied"));
    } catch {
      toast.error(t("copyFailed"));
    }
  };

  if (editing) {
    return (
      <Question id={id} field={field}>
        <AnswerControl id={id} field={field} value={value} onChange={setValue} />
        <div className="flex gap-2">
          <button
            type="button"
            className={SMALL}
            disabled={save.isPending}
            onClick={() => save.mutate([{ id: field.id, answer: value ?? "" }], { onSuccess: () => setEditing(false) })}
          >
            {t("saveAnswers")}
          </button>
          <button type="button" className={SMALL} onClick={() => setEditing(false)}>
            {t("cancel")}
          </button>
        </div>
      </Question>
    );
  }

  return (
    <li className="flex items-start gap-2">
      <div className="min-w-0 flex-1">
        <p dir="auto" className="text-xs leading-5 text-muted-foreground">{field.label}</p>
        <p dir="auto" className="line-clamp-3 text-sm break-words whitespace-pre-line text-foreground">
          {text || t("leftEmpty")}
        </p>
      </div>
      {text && field.type !== "file" && (
        <button
          type="button"
          onClick={copy}
          aria-label={t("copyAnswer", { question: field.label })}
          className="tap-target flex size-8 shrink-0 items-center justify-center rounded-control text-muted-foreground hover:bg-surface-2 hover:text-foreground"
        >
          <CopyIcon size={16} aria-hidden="true" />
        </button>
      )}
      {field.type !== "file" && (
        <button
          type="button"
          onClick={() => setEditing(true)}
          aria-label={t("editAnswer", { question: field.label })}
          className="tap-target flex size-8 shrink-0 items-center justify-center rounded-control text-muted-foreground hover:bg-surface-2 hover:text-foreground"
        >
          <PencilSimpleIcon size={16} aria-hidden="true" />
        </button>
      )}
    </li>
  );
}

function Fold({ title, children }) {
  return (
    <details className="group border-t border-line pt-3">
      <summary className="cursor-pointer text-sm font-semibold text-foreground">{title}</summary>
      <ul className="mt-3 flex flex-col gap-3">{children}</ul>
    </details>
  );
}

// The automatic submit test. Only people on the test list get this block.
function SubmitForMe({ application, submit }) {
  const t = useTranslations(NS);
  const queryClient = useQueryClient();
  const [opened, setOpened] = useState(false);
  const [approved, setApproved] = useState(false);
  const send = useMutation({
    mutationFn: () => requestJson(`/api/applications/${application._id}/submit`, { method: "POST", body: { approved: true } }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["application-form", application._id] }),
    onError: (error) => toast.error(error.message),
  });

  if (submit.blocker === "unsupported" || submit.blocker === "applied") return null;
  const note = ["running", "unconfirmed", "unanswered", "file"].includes(submit.blocker) ? submit.blocker : null;

  return (
    <div className="flex flex-col gap-3 border-t border-line pt-3">
      <h4 className="text-sm font-semibold text-foreground">{t("submit.title")}</h4>
      {["parked", "failed"].includes(submit.state) && (
        <p role="status" className="text-xs leading-5 text-foreground">
          {t(`submit.${submit.state}`)} {submit.detail && <span dir="auto">{submit.detail}</span>}
        </p>
      )}
      {note ? (
        <p role="status" className="flex items-start gap-2 text-xs leading-5 text-muted-foreground">
          {note === "running" && <SpinnerGapIcon size={16} className="mt-0.5 shrink-0 animate-spin" aria-hidden="true" />}
          {t(`submit.${note}`)}
        </p>
      ) : (
        <>
          <p className="text-xs leading-5 text-muted-foreground">{t("submit.explain")}</p>
          <a
            href={`/api/applications/${application._id}/submit`}
            target="_blank"
            rel="noreferrer"
            onClick={() => setOpened(true)}
            className={`${SMALL} self-start`}
          >
            <ArrowSquareOutIcon size={14} aria-hidden="true" />
            {t("submit.openCv")}
          </a>
          <CheckboxFieldInput
            id={`approve-${application._id}`}
            label={t("submit.approve")}
            hint={opened ? undefined : t("submit.openFirst")}
            checked={approved}
            disabled={!opened}
            onCheckedChange={setApproved}
          />
          <button
            type="button"
            disabled={!approved || send.isPending}
            onClick={() => send.mutate()}
            className="dashboard-primary-btn dashboard-primary-btn-sm self-start"
          >
            {send.isPending ? (
              <SpinnerGapIcon size={14} className="animate-spin" aria-hidden="true" />
            ) : (
              <PaperPlaneTiltIcon size={14} aria-hidden="true" />
            )}
            {t("submit.send")}
          </button>
        </>
      )}
    </div>
  );
}

/**
 * The employer's own questions with our answers: what only the user can answer
 * first, drafts to check next, and finished answers folded away.
 */
export function FormAnswers({ application }) {
  const t = useTranslations(NS);
  const queryClient = useQueryClient();
  const key = ["application-form", application._id];
  const url = `/api/applications/${application._id}/form`;
  const summaryRef = useRef(null);

  const query = useQuery({
    queryKey: key,
    queryFn: () => requestJson(url),
    refetchInterval: (q) => (q.state.data?.submit?.state === "running" ? POLL_MS : false),
  });
  const prepare = useMutation({
    mutationFn: () => requestJson(url, { method: "POST" }),
    onSuccess: (data) => queryClient.setQueryData(key, data),
    onError: (error) => toast.error(error.message),
  });
  const save = useMutation({
    mutationFn: (answers) => requestJson(url, { method: "PUT", body: { answers } }),
    onSuccess: (data) => {
      queryClient.setQueryData(key, data);
      queryClient.invalidateQueries({ queryKey: ["saved-answers"] });
      toast.success(t("saved"));
      // The saved question leaves the list, so focus moves to what is left.
      summaryRef.current?.focus();
    },
    onError: (error) => toast.error(error.message),
  });

  // A confirmed send moves the application to Applied, which closes this pack.
  const state = query.data?.submit?.state;
  const lastState = useRef(state);
  useEffect(() => {
    if (lastState.current === "running" && (state === "confirmed" || state === "already_applied")) {
      toast.success(t(`submit.${state}`));
      queryClient.invalidateQueries({ queryKey: ["applications"] });
    }
    lastState.current = state;
  }, [state, queryClient, t]);

  if (query.isPending || query.isError || !query.data.supported) return null;
  const { form, submit } = query.data;

  if (!form) {
    return (
      <div className="flex flex-col gap-2 border-t border-line pt-3">
        <h4 className="text-sm font-semibold text-foreground">{t("title")}</h4>
        <p className="text-xs leading-5 text-muted-foreground">{t("intro")}</p>
        <button type="button" onClick={() => prepare.mutate()} disabled={prepare.isPending} className={`${SMALL} self-start`}>
          {prepare.isPending ? (
            <SpinnerGapIcon size={14} className="animate-spin" aria-hidden="true" />
          ) : (
            <SparkleIcon size={14} aria-hidden="true" />
          )}
          {prepare.isPending ? t("preparing") : t("prepare")}
        </button>
        <span aria-live="polite" className="sr-only">{prepare.isPending ? t("preparing") : ""}</span>
      </div>
    );
  }

  const by = (status) => form.fields.filter((field) => field.status === status);
  const open = by("needs_you");
  const drafts = by("draft");
  const ready = by("ready");
  const optional = by("optional");
  const required = form.fields.filter((field) => field.required);
  const done = required.filter((field) => field.status === "ready").length;
  const rowId = (group, i) => `form-${application._id}-${group}-${i}`;

  return (
    <div className="flex flex-col gap-4 border-t border-line pt-3">
      <div>
        <div className="flex items-start justify-between gap-3">
        <h4 ref={summaryRef} tabIndex={-1} className="text-sm font-semibold text-foreground outline-none">
          {t("title")}
        </h4>
        {open.length > 0 && (
          <button
            type="button"
            onClick={() => prepare.mutate()}
            disabled={prepare.isPending}
            className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-foreground underline underline-offset-4"
          >
            {prepare.isPending && <SpinnerGapIcon size={14} className="animate-spin" aria-hidden="true" />}
            {t("fillAgain")}
          </button>
        )}
        </div>
        <p aria-live="polite" className="mt-1 flex items-center gap-2 text-xs leading-5 text-muted-foreground">
          {done === required.length ? (
            <>
              <CheckCircleIcon size={16} weight="fill" className="shrink-0 text-[var(--landing-accent)]" aria-hidden="true" />
              {t("allReady")}
            </>
          ) : (
            t("progress", { done, total: required.length })
          )}
        </p>
      </div>

      {open.length > 0 && (
        <OpenQuestions key={open.map((f) => f.id).join()} applicationId={application._id} fields={open} save={save} />
      )}

      {drafts.length > 0 && (
        <div className="flex flex-col gap-3 border-t border-line pt-3">
          <h4 className="text-sm font-semibold text-foreground">{t("drafts", { count: drafts.length })}</h4>
          <p className="text-xs leading-5 text-muted-foreground">{t("draftsNote")}</p>
          <ul className="flex flex-col gap-4">
            {drafts.map((field, i) => (
              <Draft key={field.id} id={rowId("draft", i)} field={field} save={save} />
            ))}
          </ul>
        </div>
      )}

      {ready.length > 0 && (
        <Fold title={t("ready", { count: ready.length })}>
          {ready.map((field, i) => (
            <AnswerRow key={`${field.id}-${asText(field.answer)}`} id={rowId("ready", i)} field={field} save={save} />
          ))}
        </Fold>
      )}
      {optional.length > 0 && (
        <Fold title={t("optional", { count: optional.length })}>
          {optional.map((field, i) => (
            <AnswerRow key={field.id} id={rowId("optional", i)} field={field} save={save} />
          ))}
        </Fold>
      )}

      {submit && <SubmitForMe application={application} submit={submit} />}
    </div>
  );
}
