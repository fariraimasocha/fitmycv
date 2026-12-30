"use client";

import { ENTER } from "@/lib/motion";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import Loader from "@/components/Loader";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion, useReducedMotion } from "motion/react";
import { toast } from "sonner";
import { useTranslations } from "next-intl";
import {
  FileTextIcon,
  EnvelopeSimpleIcon,
  BuildingsIcon,
  CalendarIcon,
  EyeIcon,
  PencilSimpleIcon,
  DownloadSimpleIcon,
  CrownIcon,
  CircleNotchIcon,
  ChatCenteredTextIcon,
  BriefcaseIcon,
  TagIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { DownloadButton, WordButton } from "@/components/ui/download-button";
import { ResumeTemplate } from "@/components/ResumePreview";
import ResumeForm from "@/components/ResumeForm";
import CoverLetterCard from "@/components/CoverLetterCard";
import WhyThisRoleCard from "@/components/WhyThisRoleCard";
import TemplatePicker from "@/components/TemplatePicker";
import FormattedDate from "@/components/FormattedDate";
import UpgradePromptModal from "@/components/UpgradePromptModal";
import PreviewUnlockGate from "@/components/PreviewUnlockGate";
import { ScaledDocument } from "@/components/cv/ScaledDocument";
import { printDocument } from "@/utils/print-document";
import { downloadDocx } from "@/utils/docx";
import { buildPdfFilename } from "@/utils/pdf-filename";
import { DEFAULT_TEMPLATE, getTemplateDefaultStyle } from "@/utils/cv-templates/metadata";
import { getTemplateFontOption, normalizeTemplateStyle } from "@/utils/cv-templates/style";
import { trackEvent } from "@/lib/analytics";
import { openSupport } from "@/lib/open-support";
import {
  DashboardPageShell,
  DashboardPageHeader,
  DashboardEmptyState,
  DashboardStatStrip,
  DashboardTabBar,
} from "@/components/dashboard";
import NextMatchCard, { MarkAppliedCard, useMarkApplied } from "@/components/dashboard/NextMatchCard";
import { useBreadcrumbStore } from "@/stores/breadcrumb-store";
import { cn } from "@/lib/utils";

const DATE_FORMAT = { month: "short", day: "numeric", year: "numeric" };

// Tab labels live in messages under tailor.tailoredDetail.
const DOCUMENT_TABS = [
  { id: "cv", icon: <FileTextIcon size={16} aria-hidden="true" /> },
  { id: "letter", icon: <EnvelopeSimpleIcon size={16} aria-hidden="true" /> },
  { id: "why", icon: <ChatCenteredTextIcon size={16} aria-hidden="true" /> },
];

const MOBILE_TABS = [
  { id: "edit", icon: <PencilSimpleIcon size={16} aria-hidden="true" /> },
  { id: "preview", icon: <EyeIcon size={16} aria-hidden="true" /> },
];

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

function Rise({ children, delay = 0, className }) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...ENTER, delay }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

function DetailSkeleton() {
  return (
    <DashboardPageShell>
      <div className="tool-skeleton h-4 w-1/2 max-w-xs rounded-sm" aria-busy="true" />
      <div className="tool-skeleton h-16 w-full rounded-plate" />
      <div className="border-b border-line pb-3">
        <div className="tool-skeleton h-control w-80 max-w-full rounded-control" />
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-12">
        <div className="tool-skeleton h-96 rounded-plate lg:col-span-7" />
        <div className="tool-skeleton h-96 rounded-plate lg:col-span-5" />
      </div>
    </DashboardPageShell>
  );
}

function TailoredCVDetail() {
  const { id } = useParams();
  const t = useTranslations("tailor.tailoredDetail");
  const tNext = useTranslations("tailor.whatNext");
  const documentTabs = DOCUMENT_TABS.map((tab) => ({ ...tab, label: t(`documentTabs.${tab.id}`) }));
  const mobileTabs = MOBILE_TABS.map((tab) => ({ ...tab, label: t(`mobileTabs.${tab.id}`) }));
  // Back from buying this one CV. The webhook usually lands within seconds,
  // so the page polls until the server stops sending the preview.
  const searchParams = useSearchParams();
  const unlockPending = searchParams.get("unlock") === "pending";
  // The checkout route sends people back here when Polar won't start.
  const checkoutFailed = searchParams.get("error") === "checkout_failed";
  const [unlockSlow, setUnlockSlow] = useState(false);
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState("cv");
  const [mobileTab, setMobileTab] = useState("edit");
  const [templateOverride, setTemplateOverride] = useState(null);
  const [styleOverride, setStyleOverride] = useState(null);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [upgradeModalContext, setUpgradeModalContext] = useState("default");
  const [whyAnswer, setWhyAnswer] = useState(null);
  const [whyLoading, setWhyLoading] = useState(false);
  const [liveValues, setLiveValues] = useState(null);
  const setDetailLabel = useBreadcrumbStore((s) => s.setDetailLabel);
  const markAppliedState = useMarkApplied(id, "tailored_detail");

  const { data: cv, isLoading } = useQuery({
    queryKey: ["tailored-cv", id],
    queryFn: async () => {
      const res = await fetch(`/api/tailored-cv/${id}`);
      if (!res.ok) throw new Error("Couldn't load this CV. Refresh the page.");
      const json = await res.json();
      return json.data;
    },
    refetchInterval: (query) =>
      unlockPending && query.state.data?.locked ? (unlockSlow ? 10000 : 2000) : false,
  });

  useEffect(() => {
    if (!unlockPending) return;
    const timer = setTimeout(() => setUnlockSlow(true), 30000);
    return () => clearTimeout(timer);
  }, [unlockPending]);

  useEffect(() => {
    if (!unlockPending || !cv || cv.locked) return;
    toast.success(t("unlock.done"));
    // Drop ?unlock=pending so a refresh does not wait again. Next keeps
    // useSearchParams in sync with the native history API.
    window.history.replaceState(null, "", `/dashboard/tailored/${id}`);
  }, [unlockPending, cv, id, t]);

  useEffect(() => {
    if (!checkoutFailed) return;
    toast.error(t("checkoutFailed.title"), {
      description: t("checkoutFailed.description"),
      action: { label: t("checkoutFailed.support"), onClick: openSupport },
    });
    window.history.replaceState(null, "", `/dashboard/tailored/${id}`);
  }, [checkoutFailed, id, t]);

  useEffect(() => {
    if (cv?.jobTitle) setDetailLabel(cv.jobTitle);
    return () => setDetailLabel(null);
  }, [cv?.jobTitle, setDetailLabel]);

  const { data: referenceCV } = useQuery({
    queryKey: ["resume"],
    queryFn: async () => {
      const res = await fetch("/api/resume");
      if (!res.ok) throw new Error("Couldn't load your CV. Refresh the page.");
      const json = await res.json();
      return json.data;
    },
  });

  const selectedTemplate = templateOverride ?? referenceCV?.template ?? DEFAULT_TEMPLATE;
  // Unsaved local change, then the stored value, then the layout's own look.
  const selectedTemplateStyle = normalizeTemplateStyle(
    styleOverride ?? referenceCV?.templateStyle ?? getTemplateDefaultStyle(selectedTemplate),
  );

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
  });

  // Switching template adopts that layout's own look; the style toolbar in the
  // picker is there to adjust from it.
  const handleTemplateChange = (template) => {
    setTemplateOverride(template);
    const nextStyle = getTemplateDefaultStyle(template);
    setStyleOverride(nextStyle);
    templateMutation.mutate({ template, templateStyle: nextStyle });
  };

  const handleTemplateStyleChange = (nextStyle) => {
    const normalized = normalizeTemplateStyle(nextStyle);
    setStyleOverride(normalized);
    templateMutation.mutate({ template: selectedTemplate, templateStyle: normalized });
  };

  const whyThisRoleMutation = useMutation({
    mutationFn: async (whyThisRole) => {
      const res = await fetch(`/api/tailored-cv/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ whyThisRole }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || t("saveError"));
      }

      return res.json();
    },
    onSuccess: () => {
      toast.success(t("answerSaved"));
      queryClient.invalidateQueries({ queryKey: ["tailored-cv", id] });
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });

  const generateWhyThisRole = async (question) => {
    if (!cv) return;
    setWhyLoading(true);
    try {
      const res = await fetch("/api/why-this-role", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tailoredCV: { basics: cv.basics, work: cv.work, skills: cv.skills },
          jobData: cv.jobData || { title: cv.jobTitle, company: cv.jobCompany },
          question,
        }),
      });
      const json = await res.json();
      if (json.code === "PREMIUM_REQUIRED") {
        setShowUpgradeModal(true);
        return;
      }
      if (!res.ok || !json.data) {
        throw new Error(json.error || t("whyError"));
      }
      setWhyAnswer(json.data);
      whyThisRoleMutation.mutate(json.data.answer);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setWhyLoading(false);
    }
  };

  const coverLetterMutation = useMutation({
    mutationFn: async (coverLetter) => {
      const res = await fetch(`/api/tailored-cv/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ coverLetter }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || t("saveError"));
      }

      return res.json();
    },
    onSuccess: () => {
      toast.success(t("letterSaved"));
      queryClient.invalidateQueries({ queryKey: ["tailored-cv", id] });
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });

  const handleValuesChange = useCallback((values) => {
    setLiveValues(values);
  }, []);

  const resumeData = useMemo(() => buildResumeData(cv), [cv]);
  // The preview follows the form as you type and the PDF is the preview, the
  // same as My CV, so what you download is what you see.
  const previewData = liveValues ? buildResumeData(liveValues) : resumeData;

  if (isLoading) {
    return <DetailSkeleton />;
  }

  if (!cv) {
    return (
      <DashboardPageShell>
        <DashboardEmptyState
          icon={WarningCircleIcon}
          title={t("notFound.title")}
          description={t("notFound.description")}
          actionLabel={t("back")}
          actionHref="/dashboard/tailored"
        />
      </DashboardPageShell>
    );
  }

  // The server sends the full CV to Pro, or to whoever bought this one, and
  // marks everything else `locked`. Gate on that, not on the session.
  const unlocked = !cv.locked;
  const unlocking = unlockPending && !unlocked;
  const hasCoverLetter = Boolean(cv.coverLetter && String(cv.coverLetter).trim());
  const hasWhyAnswer = Boolean(whyAnswer?.answer || cv.whyThisRole);

  const handleDownload = (tab, format = "pdf") => {
    const documentType = tab === "cv" ? "cv" : "cover_letter";
    if (unlocking) {
      toast.info(t("unlock.stillWorking"));
      return false;
    }
    if (!unlocked) {
      trackEvent("download_blocked", {
        document_type: documentType,
        template: selectedTemplate,
      });
      setUpgradeModalContext("download");
      setShowUpgradeModal(true);
      return false;
    }
    const save = format === "word" ? downloadDocx : printDocument;
    let printed;
    if (tab === "cv") {
      printed = save({
        kind: "cv",
        data: previewData,
        template: selectedTemplate,
        style: selectedTemplateStyle,
        filename: buildPdfFilename(previewData.basics?.name, "cv", cv.jobTitle),
      });
    } else {
      printed = save({
        kind: "cover-letter",
        content: cv.coverLetter || "",
        template: selectedTemplate,
        style: selectedTemplateStyle,
        meta: {
          name: cv.basics?.name,
          jobTitle: cv.jobTitle,
          jobCompany: cv.jobCompany,
        },
        filename: buildPdfFilename(cv.basics?.name, "cover-letter", cv.jobTitle),
      });
    }
    // A blocked pop-up or full storage: DownloadButton shows why.
    if (printed !== true) return printed;
    trackEvent(format === "word" ? "word_downloaded" : "pdf_downloaded", {
      document_type: documentType,
      template: selectedTemplate,
    });
  };

  const openDownloadPaywall = () => {
    setUpgradeModalContext("download");
    setShowUpgradeModal(true);
  };

  const downloadTab = activeTab === "letter" ? "letter" : "cv";
  const downloadLabel = activeTab === "letter" ? t("downloadLetter") : t("downloadPdf");

  return (
    <DashboardPageShell>

      <DashboardPageHeader
        title={cv.jobTitle || t("untitled")}
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {cv.jobCompany && (
              <span className="inline-flex items-center gap-2">
                <BuildingsIcon size={14} aria-hidden="true" />
                {cv.jobCompany}
              </span>
            )}
            <span className="inline-flex items-center gap-2 tabular-nums">
              <CalendarIcon size={14} aria-hidden="true" />
              <FormattedDate date={cv.createdAt} options={DATE_FORMAT} />
            </span>
          </span>
        }
        actions={
          <>
            <WordButton onClick={() => handleDownload(downloadTab, "word")} />
            <DownloadButton
              className="h-control px-4 font-medium"
              label={downloadLabel}
              idleIcon={
                unlocked ? (
                  <DownloadSimpleIcon size={16} aria-hidden="true" />
                ) : (
                  <CrownIcon size={16} aria-hidden="true" />
                )
              }
              onDownload={() => handleDownload(downloadTab)}
            />
          </>
        }
      />

      {unlocking && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-control border border-line bg-surface-2 px-4 py-3 text-sm font-medium text-ink-0"
        >
          <CircleNotchIcon size={16} className="shrink-0 animate-spin" aria-hidden="true" />
          {unlockSlow ? t("unlock.slow") : t("unlock.pending")}
        </p>
      )}

      <DashboardStatStrip
        columns={4}
        items={[
          { icon: BriefcaseIcon, label: t("stats.positions"), value: resumeData.work.length },
          { icon: TagIcon, label: t("stats.skillGroups"), value: resumeData.skills.length },
          {
            icon: EnvelopeSimpleIcon,
            label: t("stats.coverLetter"),
            value: hasCoverLetter ? t("stats.written") : t("stats.notYet"),
            tone: hasCoverLetter ? "success" : undefined,
          },
          {
            icon: ChatCenteredTextIcon,
            label: t("stats.whyThisRole"),
            value: hasWhyAnswer ? t("stats.answered") : t("stats.notYet"),
            tone: hasWhyAnswer ? "success" : undefined,
          },
        ]}
      />

      <Rise delay={0.1} className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 border-b border-line pb-3 sm:flex-row sm:items-center sm:justify-between">
          <DashboardTabBar
            tabs={documentTabs}
            activeTab={activeTab}
            onTabChange={setActiveTab}
            ariaLabel={t("sectionsAria")}
          />
          {activeTab === "cv" && (
            <DashboardTabBar
              ariaLabel={t("mobileTabs.ariaLabel")}
              tabs={mobileTabs}
              activeTab={mobileTab}
              onTabChange={setMobileTab}
              className="lg:hidden"
            />
          )}
        </div>

        {activeTab === "cv" && (
          <div className="grid items-start gap-4 lg:grid-cols-12">
            <div
              className={cn(
                "min-w-0 lg:col-span-7",
                mobileTab === "preview" && "hidden lg:block",
              )}
            >
              <ResumeForm
                // Remount on unlock: the form reads initialData once, and the
                // preview's one-line roles must not be saved over the full CV.
                key={`${cv._id}-${unlocked}`}
                initialData={resumeData}
                saveEndpoint={`/api/tailored-cv/${id}`}
                saveMethod="PUT"
                queryKey={["tailored-cv", id]}
                saveButtonLabel={t("saveTailored")}
                onValuesChange={handleValuesChange}
                lockWork={!unlocked}
                onUnlock={openDownloadPaywall}
              />
            </div>

            <div
              className={cn(
                "min-w-0 lg:col-span-5",
                mobileTab === "edit" && "hidden lg:block",
              )}
            >
              <aside className="dashboard-card overflow-hidden rounded-plate lg:sticky lg:top-20">
                <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
                  <div className="w-48 min-w-0 shrink-0 sm:w-56">
                    <TemplatePicker
                      value={selectedTemplate}
                      onChange={handleTemplateChange}
                      data={previewData}
                      style={selectedTemplateStyle}
                      onStyleChange={handleTemplateStyleChange}
                    />
                  </div>
                  <p className="truncate text-xs text-muted-foreground">
                    {t("liveUpdates")}
                  </p>
                </div>
                <div className="bg-white">
                  <PreviewUnlockGate
                    locked={!unlocked}
                    onUnlock={openDownloadPaywall}
                  >
                    <ScaledDocument>
                      <ResumeTemplate
                        data={previewData}
                        template={selectedTemplate}
                        style={selectedTemplateStyle}
                      />
                    </ScaledDocument>
                  </PreviewUnlockGate>
                </div>
              </aside>
            </div>
          </div>
        )}

        {activeTab === "letter" && (
          <PreviewUnlockGate
            locked={!unlocked}
            onUnlock={openDownloadPaywall}
          >
            <CoverLetterCard
              content={cv.coverLetter || ""}
              cv={cv}
              jobTitle={cv.jobTitle}
              editable={unlocked}
              fontStack={getTemplateFontOption(selectedTemplateStyle.font).stack}
              onSave={(content) => coverLetterMutation.mutate(content)}
              isSaving={coverLetterMutation.isPending}
            />
          </PreviewUnlockGate>
        )}

        {activeTab === "why" && (
          <WhyThisRoleCard
            answer={whyAnswer?.answer ?? cv.whyThisRole ?? ""}
            question={whyAnswer?.question}
            isLoading={whyLoading}
            onGenerate={generateWhyThisRole}
            onSave={(text) => whyThisRoleMutation.mutate(text)}
            isSaving={whyThisRoleMutation.isPending}
          />
        )}
      </Rise>

      {/* Below the document, so this page never ends on the CV alone. */}
      <section aria-labelledby="what-next-title" className="flex flex-col gap-2">
        <h2 id="what-next-title" className="text-xs font-medium text-muted-foreground">
          {tNext("title")}
        </h2>
        <div className="grid items-stretch gap-3 lg:grid-cols-2">
          <MarkAppliedCard state={markAppliedState} jobUrl={cv.jobUrl || ""} />
          <NextMatchCard excludeUrl={cv.jobUrl || ""} />
        </div>
      </section>

      <UpgradePromptModal
        open={showUpgradeModal}
        onClose={() => setShowUpgradeModal(false)}
        context={upgradeModalContext}
        job={cv ? { title: cv.jobTitle, company: cv.jobCompany } : null}
        cvId={cv?.locked ? cv._id : null}
      />
    </DashboardPageShell>
  );
}

// useSearchParams needs a Suspense boundary, same as the tailor page.
export default function TailoredCVDetailPage() {
  return (
    <Suspense fallback={<Loader />}>
      <TailoredCVDetail />
    </Suspense>
  );
}
