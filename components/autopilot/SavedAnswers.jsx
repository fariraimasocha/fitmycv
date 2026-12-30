"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { SpinnerGapIcon, XIcon } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DashboardLoadError, DashboardPanel, DashboardPanelHeader } from "@/components/dashboard";
import { ALL_COUNTRY_CODES, countryName } from "@/lib/countries";
import { requestJson } from "@/lib/request-json";

const KEY = ["saved-answers"];
const TEXT_FIELDS = ["noticePeriod", "salaryExpectation", "howHeard", "linkedin", "github", "website"];

function CountrySelect({ id, value, onChange, countries, placeholder }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id} className="w-full">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent position="popper" className="max-h-72">
        {countries.map(({ code, name }) => (
          <SelectItem key={code} value={code}>
            {name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function RemoveButton({ label, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="tap-target flex size-6 shrink-0 items-center justify-center rounded-control text-ink-3 hover:bg-surface-2 hover:text-ink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
    >
      <XIcon size={12} aria-hidden="true" />
    </button>
  );
}

function AnswersForm({ answers, fromCv }) {
  const t = useTranslations("dashboard.autopilot.answers");
  const locale = useLocale();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState(answers);
  const set = (patch) => setDraft((current) => ({ ...current, ...patch }));

  const countries = useMemo(
    () =>
      ALL_COUNTRY_CODES.map((code) => ({ code, name: countryName(code, locale) })).sort((a, b) =>
        a.name.localeCompare(b.name, locale)
      ),
    [locale]
  );

  const save = useMutation({
    mutationFn: () => requestJson("/api/autopilot/answers", { method: "PUT", body: draft }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: KEY });
      toast.success(t("saved"));
    },
    onError: (error) => toast.error(error.message),
  });

  return (
    <form
      className="mt-4 flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate();
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="answer-work-countries">{t("workCountries")}</Label>
          {/* Stays empty: each pick moves into the list below. */}
          <CountrySelect
            id="answer-work-countries"
            value=""
            onChange={(code) => set({ workCountries: [...draft.workCountries, code] })}
            countries={countries.filter(({ code }) => !draft.workCountries.includes(code))}
            placeholder={t("addCountry")}
          />
          {draft.workCountries.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {draft.workCountries.map((code) => (
                <li
                  key={code}
                  className="inline-flex min-h-8 items-center gap-1 rounded-full border border-line bg-surface-1 ps-3 pe-1 text-app-caption text-ink-1"
                >
                  {countryName(code, locale)}
                  <RemoveButton
                    label={t("remove", { name: countryName(code, locale) })}
                    onClick={() => set({ workCountries: draft.workCountries.filter((c) => c !== code) })}
                  />
                </li>
              ))}
            </ul>
          )}
          <p className="text-app-caption text-ink-3">{t("workCountriesHint")}</p>
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="answer-country">{t("country")}</Label>
          <CountrySelect
            id="answer-country"
            value={draft.country}
            onChange={(country) => set({ country })}
            countries={countries}
            placeholder={t("choose")}
          />
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="answer-relocate">{t("relocate")}</Label>
          <Select value={draft.relocate} onValueChange={(relocate) => set({ relocate })}>
            <SelectTrigger id="answer-relocate" className="w-full">
              <SelectValue placeholder={t("choose")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="yes">{t("yes")}</SelectItem>
              <SelectItem value="no">{t("no")}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {TEXT_FIELDS.map((field) => (
          <div key={field} className="flex flex-col gap-2">
            <Label htmlFor={`answer-${field}`}>{t(field)}</Label>
            <Input
              id={`answer-${field}`}
              dir="auto"
              value={draft[field]}
              maxLength={200}
              placeholder={fromCv[field] || (t.has(`${field}Example`) ? t(`${field}Example`) : undefined)}
              onChange={(event) => set({ [field]: event.target.value })}
            />
          </div>
        ))}
      </div>

      {draft.custom.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-line pt-4">
          <h3 className="text-app-label font-semibold text-ink-0">{t("fromForms")}</h3>
          <p className="text-app-caption text-ink-3">{t("fromFormsHint")}</p>
          <ul className="divide-y divide-line">
            {draft.custom.map((entry) => (
              <li key={entry.question} className="flex items-start gap-3 py-2">
                <div className="min-w-0 flex-1">
                  <p dir="auto" className="text-app-caption text-ink-3">{entry.question}</p>
                  <p dir="auto" className="text-app-label break-words text-ink-0">{entry.answer}</p>
                </div>
                <RemoveButton
                  label={t("remove", { name: entry.question })}
                  onClick={() => set({ custom: draft.custom.filter((e) => e.question !== entry.question) })}
                />
              </li>
            ))}
          </ul>
        </div>
      )}

      <div>
        <Button type="submit" variant="secondary" size="app" disabled={save.isPending}>
          {save.isPending && <SpinnerGapIcon size={14} className="animate-spin" aria-hidden="true" />}
          {t("save")}
        </Button>
      </div>
    </form>
  );
}

/** Facts employers ask for on nearly every form, asked once here. */
export function SavedAnswers() {
  const t = useTranslations("dashboard.autopilot.answers");
  const query = useQuery({ queryKey: KEY, queryFn: () => requestJson("/api/autopilot/answers") });

  return (
    <div id="saved-answers" className="scroll-mt-20">
      <DashboardPanel>
        <DashboardPanelHeader title={t("title")} description={t("description")} />
        {query.isError ? (
          <DashboardLoadError query={query} />
        ) : query.isPending ? (
          <div className="tool-skeleton mt-4 h-64 rounded-plate" aria-hidden="true" />
        ) : (
          <AnswersForm
            key={JSON.stringify(query.data.answers)}
            answers={query.data.answers}
            fromCv={query.data.fromCv}
          />
        )}
      </DashboardPanel>
    </div>
  );
}
