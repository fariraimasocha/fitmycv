"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTranslations } from "next-intl";
import { CopyIcon, PencilSimpleIcon, PlusIcon } from "@phosphor-icons/react";
import { Input } from "@/components/ui/input";
import { FORM_TOPICS, MAX_ANSWER_CHARS } from "@/lib/form-answers";
import { requestJson } from "@/lib/request-json";

const iconButton =
  "flex size-8 shrink-0 items-center justify-center rounded-control text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40";

/**
 * The questions forms repeat, answered once. Each saved answer copies with one
 * click. Saving one here makes it available on every later application.
 */
export function SavedAnswers() {
  const t = useTranslations("dashboard.appComponents.pack.answers");
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(null);
  const [value, setValue] = useState("");

  const query = useQuery({
    queryKey: ["form-answers"],
    queryFn: () => requestJson("/api/form-answers"),
  });
  const answers = query.data ?? {};

  const save = useMutation({
    mutationFn: (next) => requestJson("/api/form-answers", { method: "PUT", body: next }),
    onSuccess: (data) => {
      queryClient.setQueryData(["form-answers"], data);
      setEditing(null);
      toast.success(t("saved"));
    },
    onError: (error) => toast.error(error.message),
  });

  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(t("copied"));
    } catch {
      toast.error(t("copyFailed"));
    }
  };

  const startEdit = (topic) => {
    setEditing(topic);
    setValue(answers[topic] ?? "");
  };

  return (
    <div className="flex flex-col gap-2 border-t border-line pt-3">
      <div>
        <h4 className="font-outfit text-xs font-semibold text-foreground">{t("title")}</h4>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">{t("description")}</p>
      </div>

      {query.isError ? (
        <p className="text-xs text-muted-foreground">{t("loadError")}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-[var(--landing-line)]">
          {FORM_TOPICS.map((topic) => {
            const label = t(`topics.${topic}`);
            const answer = answers[topic];

            if (editing === topic) {
              return (
                <li key={topic} className="py-2">
                  <form
                    className="flex flex-col gap-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      save.mutate({ ...answers, [topic]: value });
                    }}
                  >
                    <label htmlFor={`form-answer-${topic}`} className="text-xs font-medium text-foreground">
                      {label}
                    </label>
                    <Input
                      id={`form-answer-${topic}`}
                      autoFocus
                      value={value}
                      maxLength={MAX_ANSWER_CHARS}
                      placeholder={t(`placeholders.${topic}`)}
                      onChange={(event) => setValue(event.target.value)}
                      className="h-control-sm bg-[var(--landing-surface)] text-xs"
                    />
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        disabled={save.isPending}
                        className="dashboard-primary-btn dashboard-primary-btn-sm"
                      >
                        {t("save")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditing(null)}
                        className="dashboard-secondary-btn dashboard-secondary-btn-sm"
                      >
                        {t("cancel")}
                      </button>
                    </div>
                  </form>
                </li>
              );
            }

            return (
              <li key={topic} className="flex items-center gap-2 py-1">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-foreground">{label}</p>
                  <p className="truncate text-xs text-muted-foreground" title={answer || undefined}>
                    {answer || t("empty")}
                  </p>
                </div>
                {answer && (
                  <button
                    type="button"
                    onClick={() => void copy(answer)}
                    className={iconButton}
                    title={t("copyLabel", { topic: label })}
                    aria-label={t("copyLabel", { topic: label })}
                  >
                    <CopyIcon size={14} aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  disabled={query.isLoading}
                  onClick={() => startEdit(topic)}
                  className={iconButton}
                  title={t(answer ? "editLabel" : "addLabel", { topic: label })}
                  aria-label={t(answer ? "editLabel" : "addLabel", { topic: label })}
                >
                  {answer ? (
                    <PencilSimpleIcon size={14} aria-hidden="true" />
                  ) : (
                    <PlusIcon size={14} aria-hidden="true" />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
