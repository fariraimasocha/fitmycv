"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { peekAtsHandoff, takeTemplateHandoff } from "@/lib/ats-handoff";
import { toast } from "sonner";
import { useLocale, useTranslations } from "next-intl";
import { trackEvent } from "@/lib/analytics";
import {
  ArrowLeftIcon,
  ArrowCounterClockwiseIcon,
  DownloadSimpleIcon,
  EyeIcon,
  PencilSimpleIcon,
  FileTextIcon,
  ListChecksIcon,
  BriefcaseIcon,
  GraduationCapIcon,
  TagIcon,
  ClockIcon,
  UploadSimpleIcon,
  SparkleIcon,
  CheckCircleIcon,
  PenIcon,
} from "@phosphor-icons/react";
import ResumeUpload from "@/components/ResumeUpload";
import ResumeForm from "@/components/ResumeForm";
import { ResumeTemplate } from "@/components/ResumePreview";
import TemplatePicker from "@/components/TemplatePicker";
import Loader from "@/components/Loader";
import { ScaledDocument } from "@/components/cv/ScaledDocument";
import {
  DashboardPageShell,
  DashboardPageHeader,
  DashboardPanel,
  DashboardStatStrip,
  DashboardTabBar,
} from "@/components/dashboard";
import { printDocument } from "@/utils/print-document";
import { downloadDocx } from "@/utils/docx";
import { WordButton } from "@/components/ui/download-button";
import { buildPdfFilename } from "@/utils/pdf-filename";
import {
  DEFAULT_TEMPLATE,
  TEMPLATE_IDS,
  TEMPLATE_METADATA,
  getTemplateDefaultStyle,
} from "@/utils/cv-templates/metadata";
import { normalizeTemplateStyle } from "@/utils/cv-templates/style";
import { cn } from "@/lib/utils";
import { dateLocale } from "@/i18n/routing";

function resolveTemplatePick(urlTemplate, handoff) {
  if (urlTemplate && TEMPLATE_IDS.includes(urlTemplate)) {
    return {
      template: urlTemplate,
      templateStyle: handoff?.template === urlTemplate ? handoff.templateStyle : null,
      source: handoff?.template === urlTemplate ? handoff.source : "url_param",
    };
  }
  if (handoff?.template && TEMPLATE_IDS.includes(handoff.template)) {
    return {
      template: handoff.template,
      templateStyle: handoff.templateStyle,
      source: handoff.source ?? null,
    };
  }
  return null;
}

function buildResumeData(source) {
  return {
    basics: source?.basics ?? {},
    work: source?.work ?? [],
    education: source?.education ?? [],
    certifications: source?.certifications ?? [],
    references: source?.references ?? [],
    skills: source?.skills ?? [],
  };
}

function formatSavedAt(value, now, t, locale) {
  if (!value) return null;
  const date = new Date(value);
  const diffMs = now - date.getTime();
  const minutes = Math.round(diffMs / 60000);
  if (minutes < 1) return t("justNow");
  if (minutes < 60) return t("minutesAgo", { count: minutes });
  const hours = Math.round(minutes / 60);
  if (hours < 24) return t("hoursAgo", { count: hours });
  const days = Math.round(hours / 24);
  if (days === 1) return t("yesterday");
  if (days < 7) return t("daysAgo", { count: days });
  return date.toLocaleDateString(dateLocale(locale), {
    day: "numeric",
    month: "short",
  });
}

const MOBILE_TABS = [
  {
    id: "edit",
    icon: <PencilSimpleIcon size={14} aria-hidden="true" />,
  },
  {
    id: "preview",
    icon: <EyeIcon size={14} aria-hidden="true" />,
  },
];

const UPLOAD_STEPS = [
  { key: "upload", icon: UploadSimpleIcon },
  { key: "read", icon: SparkleIcon },
  { key: "review", icon: CheckCircleIcon },
];

function UploadPanel({ onParsed, replacing }) {
  const t = useTranslations("tailor.resume.uploadPanel");
  return (
    <div className="grid items-start gap-4 lg:grid-cols-12">
      <DashboardPanel delay={0.05} className="lg:col-span-5">
        <h2 className="font-outfit text-base font-semibold text-foreground">
          {t("title")}
        </h2>
        <ol className="mt-2 flex flex-col divide-y divide-line">
          {UPLOAD_STEPS.map((step) => (
            <li key={step.key} className="flex gap-3 py-4 last:pb-0">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-2 text-foreground">
                <step.icon size={20} aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-medium text-foreground">
                  {t(`steps.${step.key}.title`)}
                </p>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">
                  {t(`steps.${step.key}.body`)}
                </p>
              </div>
            </li>
          ))}
        </ol>
        {replacing && (
          <p className="mt-4 rounded-control border border-line bg-surface-2 px-3 py-3 text-xs leading-5 text-ink-2">
            {t("replacingNote")}
          </p>
        )}
      </DashboardPanel>
      <DashboardPanel delay={0.1} className="lg:col-span-7">
        <ResumeUpload onParsed={onParsed} />
      </DashboardPanel>
    </div>
  );
}

function MyResumePageInner() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [parsedData, setParsedData] = useState(null);
  const [showUploadForm, setShowUploadForm] = useState(false);
  const [mobileTab, setMobileTab] = useState("edit");
  const [templateOverride, setTemplateOverride] = useState(null);
  const [styleOverride, setStyleOverride] = useState(null);
  const [liveValues, setLiveValues] = useState(null);
  const [liveReport, setLiveReport] = useState(null);
  const [now] = useState(() => Date.now());
  const templateHandoffApplied = useRef(false);
  const t = useTranslations("tailor.resume");
  const tForm = useTranslations("tailor.resumeForm");
  const tOnboarding = useTranslations("onboarding");
  const locale = useLocale();
  const mobileTabs = MOBILE_TABS.map((tab) => ({
    ...tab,
    label: t(`tabs.${tab.id}`),
  }));

  const { data: savedCV, isLoading } = useQuery({
    queryKey: ["resume"],
    queryFn: async () => {
      const res = await fetch("/api/resume");
      if (!res.ok) throw new Error("Couldn't load your CV. Refresh the page.");
      const json = await res.json();
      return json.data;
    },
  });

  const selectedTemplate =
    templateOverride ?? savedCV?.template ?? DEFAULT_TEMPLATE;
  // An unsaved local change wins over the stored value, which wins over the
  // template's own look. Without the last step a CV saved before styles
  // existed would render with the global default instead of its layout's.
  const selectedStyle = normalizeTemplateStyle(
    styleOverride ??
      savedCV?.templateStyle ??
      getTemplateDefaultStyle(selectedTemplate),
  );
  const templateName =
    TEMPLATE_METADATA.find((t) => t.id === selectedTemplate)?.name ??
    selectedTemplate;

  const templateMutation = useMutation({
    mutationFn: async (patch) => {
      const res = await fetch("/api/resume", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error("Couldn't save your template. Try again.");
      return res.json();
    },
    onSuccess: (json) => {
      if (json.data) queryClient.setQueryData(["resume"], json.data);
    },
    onError: () => {
      toast.error(t("templateSaveError.title"), {
        description: t("templateSaveError.description"),
      });
    },
  });

  // Gallery "Use this template" lands here with ?template= and/or a handoff.
  useEffect(() => {
    if (templateHandoffApplied.current || isLoading) return;
    const pick = resolveTemplatePick(
      searchParams.get("template"),
      takeTemplateHandoff(),
    );
    if (!pick) return;
    templateHandoffApplied.current = true;
    const nextStyle = normalizeTemplateStyle(
      pick.templateStyle ?? getTemplateDefaultStyle(pick.template),
    );
    /* eslint-disable react-hooks/set-state-in-effect -- one-time gallery handoff after mount */
    setTemplateOverride(pick.template);
    setStyleOverride(nextStyle);
    /* eslint-enable react-hooks/set-state-in-effect */
    trackEvent("template_handoff_consumed", {
      template: pick.template,
      source: pick.source ?? null,
    });
    if (savedCV) {
      templateMutation.mutate({
        template: pick.template,
        templateStyle: nextStyle,
      });
    }
    // templateMutation is stable enough for this one-shot; listing it retriggers.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- apply once when resume query settles
  }, [isLoading, savedCV, searchParams]);

  // Switching template adopts that layout's own look, the same as the tailor
  // page. The style toolbar is in the same dialog to re-adjust from there.
  const handleTemplateChange = (template) => {
    setTemplateOverride(template);
    const nextStyle = getTemplateDefaultStyle(template);
    setStyleOverride(nextStyle);
    templateMutation.mutate({ template, templateStyle: nextStyle });
  };

  const handleStyleChange = (nextStyle) => {
    setStyleOverride(nextStyle);
    templateMutation.mutate({
      template: selectedTemplate,
      templateStyle: nextStyle,
    });
  };

  const tailorAction = {
    label: t("tailorToJob"),
    onClick: () => router.push("/dashboard/tailor"),
  };

  // Runs after any save of the CV: the form's Save or the first upload.
  const afterSave = () => {
    setParsedData(null);
    setMobileTab("edit");
    // First PUT does not carry a template. Persist the gallery pick
    // now that a CV row exists.
    if (templateOverride) {
      templateMutation.mutate({
        template: selectedTemplate,
        templateStyle: selectedStyle,
      });
    }
    // A job from the homepage or a free checker is still waiting.
    // Take them to the tailor, where it is prefilled, now that the
    // CV exists.
    if (peekAtsHandoff()) router.push("/dashboard/tailor");
  };

  // A first upload saves straight away, like onboarding. People left after
  // uploading without pressing Save and lost the CV. Replacing a saved CV
  // still waits for review, since it overwrites what is there.
  const firstSave = useMutation({
    mutationFn: async (cv) => {
      const res = await fetch("/api/resume", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cv),
      });
      if (!res.ok) throw new Error("Couldn't save your CV.");
      return (await res.json()).data;
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(["resume"], saved);
      toast.success(tForm("saved"), { action: tailorAction });
      afterSave();
    },
    onError: (_error, cv) => {
      // Fall back to the draft so the Save button can retry.
      setParsedData(cv);
      toast.error(tOnboarding("saveError"));
    },
  });

  const handleParsed = (data) => {
    setLiveValues(null);
    setLiveReport(null);
    setShowUploadForm(false);
    setMobileTab("edit");
    if (!savedCV) {
      firstSave.mutate(data);
      return;
    }
    setParsedData(data);
  };

  const handleReUpload = () => {
    setShowUploadForm(true);
  };

  const handleValuesChange = useCallback((values, report) => {
    setLiveValues(values);
    setLiveReport(report);
  }, []);

  const source = parsedData ?? savedCV;
  const storedData = useMemo(() => buildResumeData(source), [source]);
  const previewData = liveValues ? buildResumeData(liveValues) : storedData;

  const handleDownload = (save) => {
    save({
      kind: "cv",
      data: previewData,
      template: selectedTemplate,
      style: selectedStyle,
      filename: buildPdfFilename(previewData.basics?.name, "cv"),
    });
  };

  // While the first save runs, the upload card stays in its "done" state,
  // the same as onboarding. No full-page Loader flash.
  if (isLoading) return <Loader />;

  // Upload flows: first CV, or replacing the saved one.
  if (showUploadForm || (!savedCV && !parsedData)) {
    const replacing = Boolean(savedCV);
    return (
      <DashboardPageShell>
        <DashboardPageHeader
          title={replacing ? t("replace.title") : t("upload.title")}
          description={
            replacing ? t("replace.description") : t("upload.description")
          }
          actions={
            replacing && (
              <button
                type="button"
                onClick={() => setShowUploadForm(false)}
                className="dashboard-secondary-btn"
              >
                <ArrowLeftIcon size={16} className="rtl:-scale-x-100" aria-hidden="true" />
                {t("backToCv")}
              </button>
            )
          }
        />
        <UploadPanel onParsed={handleParsed} replacing={replacing} />
      </DashboardPageShell>
    );
  }

  const isDraft = Boolean(parsedData);
  const savedAt = formatSavedAt(
    savedCV?.updatedAt,
    now,
    (key, values) => t(`savedAt.${key}`, values),
    locale,
  );

  return (
    <DashboardPageShell>
      <DashboardPageHeader
        title={isDraft ? t("review.title") : t("saved.title")}
        description={
          isDraft ? t("review.description") : t("saved.description")
        }
        actions={
          <>
            {isDraft && savedCV && (
              <button
                type="button"
                onClick={() => {
                  setParsedData(null);
                  setLiveValues(null);
                  setLiveReport(null);
                }}
                className="dashboard-secondary-btn"
              >
                <ArrowLeftIcon size={16} aria-hidden="true" />
                {t("discard")}
              </button>
            )}
            <button
              type="button"
              onClick={handleReUpload}
              className="dashboard-secondary-btn"
            >
              <ArrowCounterClockwiseIcon size={16} aria-hidden="true" />
              {isDraft ? t("uploadDifferent") : t("replaceCv")}
            </button>
            {/* A saved CV's next step is tailoring it, so that is the one
                primary button. Download stays, one rank down. In a draft,
                Save in the sticky bar is the primary action. */}
            <button
              type="button"
              onClick={() => handleDownload(printDocument)}
              className="dashboard-secondary-btn"
            >
              <DownloadSimpleIcon size={16} aria-hidden="true" />
              {t("downloadPdf")}
            </button>
            <WordButton onClick={() => handleDownload(downloadDocx)} />
            {!isDraft && savedCV && (
              <Link href="/dashboard/jobs" className="dashboard-secondary-btn">
                <BriefcaseIcon size={16} aria-hidden="true" />
                {t("seeMatchingJobs")}
              </Link>
            )}
            {!isDraft && savedCV && (
              <Link href="/dashboard/tailor" className="dashboard-primary-btn">
                <PenIcon size={16} aria-hidden="true" />
                {t("tailorToJob")}
              </Link>
            )}
          </>
        }
      />

      <DashboardStatStrip
        columns={5}
        items={[
          {
            icon: ListChecksIcon,
            label: t("stats.checks"),
            value: liveReport
              ? t("stats.checksPassed", {
                  passed: liveReport.passedChecks,
                  total: liveReport.totalChecks,
                })
              : t("stats.checking"),
            tone: "accent",
          },
          {
            icon: BriefcaseIcon,
            label: t("stats.positions"),
            value: previewData.work?.length ?? 0,
          },
          {
            icon: GraduationCapIcon,
            label: t("stats.education"),
            value: previewData.education?.length ?? 0,
          },
          {
            icon: TagIcon,
            label: t("stats.skillGroups"),
            value: previewData.skills?.length ?? 0,
          },
          isDraft
            ? { icon: FileTextIcon, label: t("stats.template"), value: templateName }
            : {
                icon: ClockIcon,
                label: t("stats.lastSaved"),
                value: savedAt ?? t("stats.notYet"),
              },
        ]}
      />

      <DashboardTabBar
        ariaLabel={t("tabs.ariaLabel")}
        tabs={mobileTabs}
        activeTab={mobileTab}
        onTabChange={setMobileTab}
        className="lg:hidden"
      />

      <div className="grid items-start gap-4 lg:grid-cols-12">
        <div
          className={cn(
            "min-w-0 lg:col-span-7",
            mobileTab === "preview" && "hidden lg:block",
          )}
        >
          <ResumeForm
            key={isDraft ? "draft" : (savedCV?._id ?? "saved")}
            initialData={storedData}
            rawText={source?.rawText}
            isDraft={isDraft}
            onValuesChange={handleValuesChange}
            savedAction={tailorAction}
            onSaved={afterSave}
          />
        </div>

        <div
          className={cn(
            "min-w-0 lg:col-span-5",
            mobileTab === "edit" && "hidden lg:block",
          )}
        >
          <aside className="dashboard-card overflow-hidden rounded-plate lg:sticky lg:top-20">
            <div className="flex items-center justify-between gap-3 border-b border-line px-3 py-3">
              <div className="w-48 min-w-0 shrink-0 sm:w-56">
                <TemplatePicker
                  value={selectedTemplate}
                  onChange={handleTemplateChange}
                  data={previewData}
                  style={selectedStyle}
                  onStyleChange={handleStyleChange}
                />
              </div>
              <p className="truncate text-xs text-muted-foreground">
                {t("liveUpdates")}
              </p>
            </div>
            <div className="bg-white">
              <ScaledDocument>
                <ResumeTemplate
                  data={previewData}
                  template={selectedTemplate}
                  style={selectedStyle}
                />
              </ScaledDocument>
            </div>
          </aside>
        </div>
      </div>
    </DashboardPageShell>
  );
}

export default function MyResumePage() {
  return (
    <Suspense fallback={<Loader />}>
      <MyResumePageInner />
    </Suspense>
  );
}
