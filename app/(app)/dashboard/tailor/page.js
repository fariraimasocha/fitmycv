"use client";

import { ENTER } from "@/lib/motion";
import { Suspense, useCallback, useEffect, useState, useRef, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion, useReducedMotion } from "motion/react";
import { toast } from "sonner";
import { useTranslations } from "next-intl";
import {
  SpinnerGapIcon,
  LinkIcon,
  FileTextIcon,
  EnvelopeSimpleIcon,
  DownloadSimpleIcon,
  ChartBarIcon,
  BinocularsIcon,
  ChatTeardropDotsIcon,
  LinkedinLogoIcon,
  CrownIcon,
  PencilSimpleIcon,
  EyeIcon,
  ChatCenteredTextIcon,
  CheckIcon,
  BriefcaseIcon,
  ArrowRightIcon,
  ClockCounterClockwiseIcon,
  ListChecksIcon,
  CaretDownIcon,
  CaretUpIcon,
  CheckCircleIcon,
  PenIcon,
} from "@phosphor-icons/react";
import { AnimatedNumber } from "@/components/charts/AnimatedNumber";
import { DownloadButton, WordButton } from "@/components/ui/download-button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import JobRequirementsCard from "@/components/JobRequirementsCard";
import CvHealthCard from "@/components/CvHealthCard";
import BeforeAfterCard from "@/components/BeforeAfterCard";
import GapQuestionsCard from "@/components/GapQuestionsCard";
import { changedBullets } from "@/lib/bullet-diff";
import { applyReviewFixes } from "@/lib/review-fixes";
import JobMatchScoreCard from "@/components/JobMatchScoreCard";
import { ResumeTemplate } from "@/components/ResumePreview";
import ResumeForm from "@/components/ResumeForm";
import CoverLetterCard from "@/components/CoverLetterCard";
import TemplatePicker from "@/components/TemplatePicker";
import ATSScoreCard from "@/components/ATSScoreCard";
import CompanyResearchCard from "@/components/CompanyResearchCard";
import InterviewPrepCard from "@/components/InterviewPrepCard";
import WhyThisRoleCard from "@/components/WhyThisRoleCard";
import LinkedInOutreachModal from "@/components/LinkedInOutreachModal";
import UpgradePromptModal from "@/components/UpgradePromptModal";
import { useClientPricing } from "@/components/pricing/PricingCards";
import { SHOW_SINGLE } from "@/lib/pricing";
import PreviewUnlockGate from "@/components/PreviewUnlockGate";
import { ScaledDocument } from "@/components/cv/ScaledDocument";
import { printDocument } from "@/utils/print-document";
import { downloadDocx } from "@/utils/docx";
import { openSupport } from "@/lib/open-support";
import { buildPdfFilename } from "@/utils/pdf-filename";
import {
  DEFAULT_TEMPLATE,
  TEMPLATE_IDS,
  getTemplateDefaultStyle,
} from "@/utils/cv-templates/metadata";
import { getTemplateFontOption, normalizeTemplateStyle } from "@/utils/cv-templates/style";
import {
  DashboardPageShell,
  DashboardPageHeader,
  DashboardPanel,
  DashboardPanelHeader,
  DashboardTabBar,
  DashboardFilterPills,
} from "@/components/dashboard";
import { GradeBadge, AtsScoreChip } from "@/components/GradeBadge";
import {
  getRecentJobUrls,
  getServerRecentJobUrls,
  rememberJobUrl,
  subscribeRecentJobUrls,
} from "@/lib/recent-job-urls";
import { handoffMode, takeAtsHandoff, takeTemplateHandoff } from "@/lib/ats-handoff";
import { textAfterLink } from "@/lib/ats-detect";
import Loader from "@/components/Loader";
import NextMatchCard, {
  MarkAppliedCard,
  tailorNextHref,
  useMarkApplied,
  useNextMatch,
} from "@/components/dashboard/NextMatchCard";
import { Rebuild } from "@lucasmarkes/hairline/react";
import { trackEvent } from "@/lib/analytics";
import { cn } from "@/lib/utils";

// Matches the extract route's minimum, so the button never sends a paste it would refuse.
const MIN_JOB_TEXT_CHARS = 150;

// Labels for these lists live in messages under tailor.tailorPage.
const STEPS = ["job", "tailor", "review"];

const JOB_INPUT_TABS = ["link", "text"];

const MOBILE_TABS = [
  { id: "edit", icon: <PencilSimpleIcon size={14} aria-hidden="true" /> },
  { id: "preview", icon: <EyeIcon size={14} aria-hidden="true" /> },
];

const RESULT_TABS = [
  { id: "cv", icon: <FileTextIcon size={14} aria-hidden="true" /> },
  { id: "letter", icon: <EnvelopeSimpleIcon size={14} aria-hidden="true" /> },
  { id: "ats", icon: <ChartBarIcon size={14} aria-hidden="true" /> },
  { id: "why", icon: <ChatCenteredTextIcon size={14} aria-hidden="true" /> },
  { id: "research", icon: <BinocularsIcon size={14} aria-hidden="true" /> },
  { id: "interview", icon: <ChatTeardropDotsIcon size={14} aria-hidden="true" /> },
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

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** A quiet stepper: numbered dots joined by a hairline. Done steps tick. */
function StepRail({ current }) {
  const t = useTranslations("tailor.tailorPage.steps");
  return (
    <ol className="flex items-center gap-2 sm:gap-3">
      {STEPS.map((step, index) => {
        const number = index + 1;
        const state = number < current ? "done" : number === current ? "current" : "next";
        return (
          <li
            key={step}
            aria-current={state === "current" ? "step" : undefined}
            className="flex min-w-0 items-center gap-2 sm:gap-3 [&:not(:last-child)]:flex-1"
          >
            <span
              className={cn(
                "flex size-7 shrink-0 items-center justify-center rounded-full font-outfit text-xs font-semibold tabular-nums",
                state === "done" && "bg-[var(--landing-success-soft)] text-[var(--landing-success)]",
                state === "current" && "bg-ink-0 text-surface-0",
                state === "next" && "border border-line text-muted-foreground",
              )}
            >
              {state === "done" ? <CheckIcon size={14} aria-hidden="true" /> : number}
            </span>
            {/* Phones show only the current label, so the row never wraps. */}
            <span
              className={cn(
                "truncate text-sm",
                state === "current" ? "font-medium text-foreground" : "hidden text-muted-foreground sm:inline",
              )}
            >
              {t(`${step}.title`)}
            </span>
            {number < STEPS.length && (
              <span aria-hidden="true" className="h-px min-w-4 flex-1 bg-line" />
            )}
          </li>
        );
      })}
    </ol>
  );
}

function Tailor() {
  const { data: session } = useSession();
  const t = useTranslations("tailor.tailorPage");
  const tNext = useTranslations("tailor.whatNext");
  const tAts = useTranslations("tailor.ats");
  const jobInputTabs = JOB_INPUT_TABS.map((key) => ({ key, label: t(`inputTabs.${key}`) }));
  const mobileTabs = MOBILE_TABS.map((tab) => ({ ...tab, label: t(`mobileTabs.${tab.id}`) }));
  const resultTabs = RESULT_TABS.map((tab) => ({ ...tab, label: t(`resultTabs.${tab.id}`) }));
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const router = useRouter();
  // Prefilled when arriving from /jobs. That pool already holds the URL, so
  // the user never retypes it. Lazy initializer: read once, then it is theirs.
  const [urlParam] = useState(() => searchParams.get("url"));
  // auto=1 (from /jobs or the next match card) reads the job on arrival.
  const [autoParam] = useState(() => searchParams.get("auto") === "1");
  const autoStarted = useRef(false);
  const [url, setUrl] = useState(urlParam ?? "");
  // Some boards block scraping, so a pasted description is the fallback.
  const [jobInputMode, setJobInputMode] = useState("link");
  const [jobText, setJobText] = useState("");
  // Text that arrived with its link. The link counts only while the text is
  // unchanged, so a different posting never gets the wrong address.
  const [handoffJob, setHandoffJob] = useState(null);
  const jobLink =
    jobInputMode === "link"
      ? url.trim()
      : handoffJob?.jobText === jobText
        ? handoffJob.jobUrl
        : "";
  const [jobData, setJobData] = useState(null);
  // The job form folds into a summary bar once a job is in. `editingJob`
  // reopens it to swap the posting without leaving the page.
  const [editingJob, setEditingJob] = useState(false);
  // Requirements and match fold away once the CV is tailored so the result
  // has the page. This brings them back.
  const [showJobDetails, setShowJobDetails] = useState(true);
  const [tailorResult, setTailorResult] = useState(null);
  const [savedId, setSavedId] = useState(null);
  // The link this result was tailored from, fixed at tailor time so editing
  // the job field does not refetch the next match on every keystroke.
  const [tailoredUrl, setTailoredUrl] = useState("");
  const [mobileTab, setMobileTab] = useState("preview");
  const [liveValues, setLiveValues] = useState(null);
  const [activeTab, setActiveTab] = useState("cv");
  const [templateOverride, setTemplateOverride] = useState(null);
  const [templateStyleOverride, setTemplateStyleOverride] = useState(null);
  const [atsScore, setAtsScore] = useState(null);
  const [atsLoading, setAtsLoading] = useState(false);
  const [preAtsScore, setPreAtsScore] = useState(null);
  const [evidence, setEvidence] = useState(null);
  const [bulletPairs, setBulletPairs] = useState([]);
  const [fixPairs, setFixPairs] = useState([]);
  const [evidenceLoading, setEvidenceLoading] = useState(false);
  const [companyBrief, setCompanyBrief] = useState(null);
  const [companyBriefLoading, setCompanyBriefLoading] = useState(false);
  const [matchScore, setMatchScore] = useState(null);
  const [matchScoreLoading, setMatchScoreLoading] = useState(false);
  const [cachedReferenceCV, setCachedReferenceCV] = useState(null);
  // A yes to a gap question changes the reference CV. Until the next tailor,
  // the CV on the page does not use it.
  const [gapAnswersWaiting, setGapAnswersWaiting] = useState(false);
  const [tailorRuns, setTailorRuns] = useState(0);
  const [interviewPrep, setInterviewPrep] = useState(null);
  const [interviewPrepLoading, setInterviewPrepLoading] = useState(false);
  const [linkedInModalOpen, setLinkedInModalOpen] = useState(false);
  const [whyThisRole, setWhyThisRole] = useState(null);
  const [whyLoading, setWhyLoading] = useState(false);
  const [applyingFix, setApplyingFix] = useState(null);
  const [appliedFixes, setAppliedFixes] = useState([]);
  // Points the last applied ATS fix added, shown on the score card.
  const [fixGain, setFixGain] = useState(0);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [upgradeModalContext, setUpgradeModalContext] = useState("default");
  const pricing = useClientPricing();
  const recentUrls = useSyncExternalStore(
    subscribeRecentJobUrls,
    getRecentJobUrls,
    getServerRecentJobUrls,
  );
  const tailorRef = useRef(null);
  // Review fixes apply instantly, so clicks can outrun the network. Saves go
  // out one at a time, and only the newest score check may land.
  const saveQueue = useRef(Promise.resolve());
  const latestScoreRun = useRef(0);

  // ATS free tools stash the posting in sessionStorage. Read and clear it after
  // mount, so the server render and the first client render agree.
  useEffect(() => {
    const handoff = takeAtsHandoff();
    /* eslint-disable react-hooks/set-state-in-effect -- one-time read of the sessionStorage handoff on mount; the effect is what keeps SSR/hydration in sync */
    const mode = handoffMode(handoff);
    if (mode === "link") {
      setJobInputMode("link");
      setUrl(handoff.jobUrl);
      trackEvent("hero_link_consumed", { source: handoff.source ?? null });
      return;
    }
    // The link came in the URL only (a magic link opened in a new tab, or
    // /jobs). It is already prefilled, so this just counts it.
    if (!handoff && urlParam) {
      trackEvent("hero_link_consumed", { source: "url_param" });
      return;
    }
    if (mode !== "text") return;
    setJobInputMode("text");
    setJobText(handoff.jobText);
    if (handoff.jobUrl) {
      setUrl(handoff.jobUrl);
      setHandoffJob({ jobText: handoff.jobText, jobUrl: handoff.jobUrl });
    }
    setEditingJob(true);
    /* eslint-enable react-hooks/set-state-in-effect */
    trackEvent("ats_handoff_consumed", {
      score: handoff.score ?? null,
      source: handoff.source ?? null,
      chars: handoff.jobText.length,
    });
  }, [urlParam]);

  const { data: referenceCVRecord } = useQuery({
    queryKey: ["resume"],
    queryFn: async () => {
      const res = await fetch("/api/resume");
      if (!res.ok) throw new Error("Couldn't load your CV. Refresh the page.");
      const json = await res.json();
      return json.data;
    },
  });

  const selectedTemplate = templateOverride ?? referenceCVRecord?.template ?? DEFAULT_TEMPLATE;
  const selectedTemplateStyle = normalizeTemplateStyle(
    templateStyleOverride ??
      referenceCVRecord?.templateStyle ??
      getTemplateDefaultStyle(selectedTemplate),
  );

  const templateMutation = useMutation({
    mutationFn: async ({ template, templateStyle }) => {
      const res = await fetch("/api/resume", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ template, templateStyle }),
      });
      if (!res.ok) throw new Error("Couldn't save your template. Try again.");
      return res.json();
    },
    onSuccess: (json) => {
      if (json.data) queryClient.setQueryData(["resume"], json.data);
    },
  });

  // Gallery pick can land on tailor when the user already has a CV. Apply once.
  const templateHandoffApplied = useRef(false);
  useEffect(() => {
    if (templateHandoffApplied.current || !referenceCVRecord) return;
    const urlTemplate = searchParams.get("template");
    const handoff = takeTemplateHandoff();
    const templateId =
      (urlTemplate && TEMPLATE_IDS.includes(urlTemplate) && urlTemplate) ||
      (handoff?.template && TEMPLATE_IDS.includes(handoff.template) && handoff.template) ||
      null;
    if (!templateId) return;
    templateHandoffApplied.current = true;
    const nextStyle = normalizeTemplateStyle(
      (handoff?.template === templateId && handoff.templateStyle) ||
        getTemplateDefaultStyle(templateId),
    );
    /* eslint-disable react-hooks/set-state-in-effect -- one-time gallery handoff */
    setTemplateOverride(templateId);
    setTemplateStyleOverride(nextStyle);
    /* eslint-enable react-hooks/set-state-in-effect */
    trackEvent("template_handoff_consumed", {
      template: templateId,
      source: handoff?.source ?? (urlTemplate ? "url_param" : null),
    });
    templateMutation.mutate({ template: templateId, templateStyle: nextStyle });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one-shot after resume loads
  }, [referenceCVRecord, searchParams]);

  // Switching template adopts that layout's own look. Carrying the previous
  // style across instead would mean picking "Technical" and not getting the
  // monospace face that is the reason to pick it. The toolbar is right there
  // to re-adjust afterwards.
  const handleTemplateChange = (template) => {
    setTemplateOverride(template);
    const nextStyle = getTemplateDefaultStyle(template);
    setTemplateStyleOverride(nextStyle);
    templateMutation.mutate({ template, templateStyle: nextStyle });
  };

  const handleTemplateStyleChange = (nextStyle) => {
    const normalized = normalizeTemplateStyle(nextStyle);
    setTemplateStyleOverride(normalized);
    templateMutation.mutate({ template: selectedTemplate, templateStyle: normalized });
  };

  // Lives here rather than in the ATS tab, so the review is still there after
  // a look at the CV tab.
  const reviewMutation = useMutation({
    mutationFn: async ({ cv, findings }) => {
      const res = await fetch("/api/ats-review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cv,
          jobData,
          findings: findings.map((f) => ({ code: f.code, severity: f.severity, message: f.title })),
        }),
      });
      if (!res.ok) {
        const failure = await res.json().catch(() => ({}));
        throw new Error(failure.error || tAts("review.error"));
      }
      return (await res.json()).data;
    },
    onError: (error) => toast.error(error.message),
  });

  const extractMutation = useMutation({
    // input is { url } or { text }
    mutationFn: async (input) => {
      const res = await fetch("/api/job/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
        // Scrape plus parse finishes well inside this. Past it, show an error
        // rather than leave the user watching a spinner.
        signal: AbortSignal.timeout(90_000),
      });

      if (!res.ok) {
        const err = await res.json();
        throw Object.assign(new Error(err.error || t("errors.extract")), { stage: err.stage });
      }

      const result = await res.json();
      // A login wall or cookie banner parses into an empty job. Tailoring
      // against nothing wastes the user's time, so treat it as a failed read
      // and offer the paste box instead.
      const job = result.data ?? {};
      const found = [job.requirements, job.responsibilities, job.qualifications].some((list) => list?.length);
      if (!job.title && !found) {
        throw Object.assign(new Error(t("errors.shortText")), { stage: "empty" });
      }
      return result;
    },
    onSuccess: (result) => {
      setJobData(result.data);
      setEditingJob(false);
      setShowJobDetails(true);
      setTailorResult(null);
      setSavedId(null);
      setLiveValues(null);
      setMobileTab("preview");
      setAtsScore(null);
      setCompanyBrief(null);
      setMatchScore(null);
      setPreAtsScore(null);
      setEvidence(null);
      setBulletPairs([]);
      setFixPairs([]);
      setWhyThisRole(null);
      setAppliedFixes([]);
      reviewMutation.reset();
      trackEvent("job_requirements_extracted", {
        has_company: Boolean(result.data?.company),
        has_job_title: Boolean(result.data?.title),
      });

      // Auto-trigger job match scoring + pre-ATS score in background. The match
      // score is Pro only: free users get a 402, so they see a locked card instead.
      const canScoreMatch = Boolean(session?.user?.isPremium);
      setMatchScoreLoading(canScoreMatch);
      fetch("/api/resume")
        .then((res) => res.json())
        .then((cvData) => {
          if (!cvData.data) {
            setMatchScoreLoading(false);
            return;
          }
          const referenceCV = {
            basics: cvData.data.basics,
            work: cvData.data.work,
            education: cvData.data.education,
            certifications: cvData.data.certifications ?? [],
            references: cvData.data.references ?? [],
            skills: cvData.data.skills,
          };
          setCachedReferenceCV(referenceCV);

          const preAtsPromise = fetch("/api/ats-score", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ tailoredCV: referenceCV, jobData: result.data }),
          })
            .then((res) => res.json())
            .then((res) => {
              if (res?.data) setPreAtsScore(res.data);
            });

          // Free for everyone: which requirements their CV already shows, with
          // the line that shows it. A failure just leaves the plain list.
          // The Pro match score is worked out from these labels by the
          // server, with no second model call.
          // ponytail: no labels (model down or rate limited) means no match
          // score. A keyword-only fallback is the upgrade path if that bites.
          setEvidenceLoading(true);
          const evidencePromise = fetch("/api/job/evidence", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ referenceCV, jobData: result.data }),
          })
            .then((res) => (res.ok ? res.json() : null))
            .then((res) => {
              if (!res?.data) return null;
              setEvidence(res.data);
              const all = [...res.data.requirements, ...res.data.qualifications];
              trackEvent("requirements_checked", {
                total: all.length,
                met: all.filter((c) => c.status === "met").length,
                partial: all.filter((c) => c.status === "partial").length,
              });
              return res.data;
            })
            .catch(() => null)
            .finally(() => setEvidenceLoading(false));

          const scorePromise = canScoreMatch
            ? evidencePromise
                .then((labels) =>
                  labels
                    ? fetch("/api/job/score", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ jobData: result.data, evidence: labels }),
                      }).then((res) => res.json())
                    : null,
                )
                .then((res) => {
                  if (res?.data) setMatchScore(res.data);
                })
            : null;

          return Promise.all([scorePromise, preAtsPromise]);
        })
        .catch(() => {})
        .finally(() => setMatchScoreLoading(false));

      // Auto-trigger company research in background
      if (result.data?.company && result.data.company.length > 2) {
        setCompanyBriefLoading(true);
        fetch("/api/company-research", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            companyName: result.data.company,
            jobTitle: result.data.title || "",
            jobUrl: jobLink,
          }),
        })
          .then((res) => res.json())
          .then((res) => {
            if (res.data) setCompanyBrief(res.data);
          })
          .catch(() => {})
          .finally(() => setCompanyBriefLoading(false));
      }

      if (jobLink) {
        rememberJobUrl(jobLink, result.data?.title || "");
      }
      // One click: tailoring starts as soon as the job is read. Requirements and
      // the match score fill in while the CV is being written.
      startTailor(result.data);
      setTimeout(() => {
        tailorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 100);
    },
    onError: (error, input) => {
      if (input?.url) {
        let host = null;
        try {
          host = new URL(input.url).hostname;
        } catch {}
        trackEvent("job_extract_failed", {
          host,
          stage: error.stage ?? (error.name === "TimeoutError" ? "timeout" : "request"),
        });
      }
      // A blocked link is a dead end unless the paste box is one click away.
      // Why a link failed is our problem, not the user's. One plain message.
      toast.error(input?.url || error.name === "TimeoutError" ? t("errors.extract") : error.message, {
        action: input?.url
          ? { label: t("inputTabs.text"), onClick: () => setJobInputMode("text") }
          : undefined,
      });
    },
  });

  // Start once. The ref survives StrictMode's second effect run, and dropping
  // auto from the address means a refresh does not read the job again.
  useEffect(() => {
    if (!autoParam || !urlParam || autoStarted.current) return;
    autoStarted.current = true;
    trackEvent("tailor_auto_started");
    extractMutation.mutate({ url: urlParam.trim() });
    const params = new URLSearchParams(window.location.search);
    params.delete("auto");
    const query = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
  }, [autoParam, urlParam, extractMutation]);

  // Takes the job as an argument: when chained from extract, `jobData` state
  // has not re-rendered yet.
  const tailorMutation = useMutation({
    mutationFn: async ({ job, replaceId }) => {
      // A dropped connection, a timeout or an HTML error page from the
      // worker all become the same plain message, never "Failed to fetch".
      const failed = () => Object.assign(new Error(t("errors.tailor")), { support: true });

      // Fetch reference CV first
      const cvRes = await fetch("/api/resume").catch(() => null);
      if (!cvRes) throw failed();
      const cvData = await cvRes.json().catch(() => ({}));

      if (!cvData.data) {
        throw Object.assign(new Error(t("errors.noCv")), { code: "NO_CV" });
      }

      const referenceCV = {
        basics: cvData.data.basics,
        work: cvData.data.work,
        education: cvData.data.education,
        certifications: cvData.data.certifications ?? [],
        references: cvData.data.references ?? [],
        skills: cvData.data.skills,
      };

      // Call tailor API
      const res = await fetch("/api/tailor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          referenceCV,
          jobData: job,
          jobUrl: jobLink,
          // Set when tailoring again after a gap answer: the saved CV is
          // replaced, so the application is not filed twice.
          replaceId,
          // ponytail: matchScore can still be loading if tailor finishes first;
          // then only the application's grade is missing.
          matchScore: matchScore?.globalScore,
          matchGrade: matchScore?.globalGrade,
        }),
        // ponytail: generous ceiling. The route allows Groq 60s plus a retry.
        signal: AbortSignal.timeout(150_000),
      }).catch(() => null);
      if (!res) throw failed();

      const body = await res.json().catch(() => null);
      if (!res.ok || !body) {
        const error = body?.error ? new Error(body.error) : failed();
        error.code = body?.code;
        error.support = true;
        throw error;
      }

      return body;
    },
    onSuccess: (result) => {
      setTailorResult(result.data);
      // The tailor route saves the CV (and its application) itself.
      setSavedId(result.data.savedId);
      setTailorRuns((n) => n + 1);
      setGapAnswersWaiting(false);
      setTailoredUrl(jobLink);
      setAtsScore(result.data.atsScore);
      queryClient.invalidateQueries({ queryKey: ["tailored-cvs"] });
      setLiveValues(null);
      setMobileTab("preview");
      setShowJobDetails(false);
      setActiveTab("cv");
      setWhyThisRole(null);
      setAppliedFixes([]);
      reviewMutation.reset();
      setFixGain(0);
      const pairs = changedBullets(
        cachedReferenceCV,
        result.data?.tailoredCV,
        (result.data?.keywordsInjected || []).map((k) => k.keyword),
      );
      setBulletPairs(pairs);
      setFixPairs([]);
      trackEvent("cv_tailored", {
        is_premium: Boolean(session?.user?.isPremium),
        has_cover_letter: Boolean(result.data?.coverLetter),
        before_after_pairs: pairs.length,
      });
      // The route files every tailored CV under Applications, a Pro page.
      if (session?.user?.isPremium) {
        toast.success(t("tailored"), {
          description: t("addedToApplications"),
          action: { label: t("openApplications"), onClick: () => router.push("/dashboard/applications") },
        });
      } else {
        toast.success(t("tailored"));
      }

      // No popup after tailoring. The result is the peak of this flow, and
      // on Oct 27 2026 the auto-opened paywall reached 7 people who tailored
      // a CV and none started checkout from it. The price sits under Download instead and
      // the modal opens when someone actually asks for the PDF.
    },
    onError: (error) => {
      if (error.code === "PREMIUM_REQUIRED") {
        setUpgradeModalContext("default");
        setShowUpgradeModal(true);
        return;
      }
      if (error.code === "NO_CV") {
        toast.error(error.message, {
          action: { label: t("uploadCv"), onClick: () => router.push("/dashboard/resume") },
        });
        return;
      }
      toast.error(error.message, {
        action: error.support ? { label: t("contactSupport"), onClick: openSupport } : undefined,
      });
    },
  });

  // Reading the job and tailoring are long AI calls with no real progress to
  // report, so count the seconds instead. A ticking number shows the page is
  // still working. Reading chains into tailoring, so one count spans both.
  const working = extractMutation.isPending || tailorMutation.isPending;
  const [tailorSeconds, setTailorSeconds] = useState(0);
  useEffect(() => {
    if (!working) return;
    const started = Date.now();
    const id = setInterval(() => setTailorSeconds(Math.round((Date.now() - started) / 1000)), 1000);
    return () => {
      clearInterval(id);
      setTailorSeconds(0);
    };
  }, [working]);
  const elapsedBadge =
    tailorSeconds > 0 ? <span className="tabular-nums opacity-70">{tailorSeconds}s</span> : null;

  const handleValuesChange = useCallback((values) => {
    setLiveValues(values);
  }, []);

  // The end of the flow: apply to this job, then the next one.
  const markAppliedState = useMarkApplied(savedId, "tailor_result");
  const { data: nextMatch } = useNextMatch(tailoredUrl, Boolean(tailorResult));

  // "Paste another job link" from the result. The address may not change, so
  // clear the job here rather than rely on navigation.
  const startOver = () => {
    setJobData(null);
    setTailorResult(null);
    setSavedId(null);
    setUrl("");
    setJobText("");
    setJobInputMode("link");
    setEditingJob(false);
    window.scrollTo({ top: 0 });
  };

  // The preview follows the editor as you type, the same as My CV, and the
  // PDF is the preview.
  const previewData = tailorResult
    ? liveValues
      ? buildResumeData(liveValues)
      : buildResumeData(tailorResult.tailoredCV)
    : null;

  const handleDownload = (tab, format = "pdf") => {
    if (!tailorResult) return false;
    const documentType = tab === "cv" ? "cv" : "cover_letter";
    const isPremium = !!session?.user?.isPremium;
    if (!isPremium) {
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
        filename: buildPdfFilename(previewData.basics?.name, "cv", jobData?.title),
      });
    } else {
      printed = save({
        kind: "cover-letter",
        content: tailorResult.coverLetter || "",
        template: selectedTemplate,
        style: selectedTemplateStyle,
        meta: {
          name: tailorResult.tailoredCV.basics?.name,
          jobTitle: jobData?.title,
          jobCompany: jobData?.company,
        },
        filename: buildPdfFilename(tailorResult.tailoredCV.basics?.name, "cover-letter", jobData?.title),
      });
    }
    // A blocked pop-up or full storage: DownloadButton shows why.
    if (printed !== true) return printed;
    trackEvent(format === "word" ? "word_downloaded" : "pdf_downloaded", {
      document_type: documentType,
      template: selectedTemplate,
    });
    // The end of this flow: point at the one thing left to do, a few
    // seconds after the print tab takes focus.
    if (tab === "cv" && tailorResult.coverLetter) {
      toast(t("result.nextLetter"), {
        duration: 8000,
        action: { label: t("result.viewLetter"), onClick: () => setActiveTab("letter") },
      });
    } else if (nextMatch && !nextMatch.locked && nextMatch.applyUrl) {
      toast(tNext("downloadNextMatch", { title: nextMatch.title }), {
        duration: 8000,
        action: {
          label: tNext("tailorItNext"),
          onClick: () => {
            trackEvent("next_match_tailored", { locked: false });
            router.push(tailorNextHref(nextMatch.applyUrl));
          },
        },
      });
    } else if (savedId && !markAppliedState.applied) {
      toast(tNext("downloadMarkApplied"), {
        duration: 8000,
        action: { label: tNext("markApplied"), onClick: () => markAppliedState.markApplied(null) },
      });
    } else {
      toast(t("result.nextApplications"), {
        duration: 8000,
        action: { label: t("openApplications"), onClick: () => router.push("/dashboard/applications") },
      });
    }
  };

  const persistTailoredCV = (patch) => {
    if (!savedId) return;
    saveQueue.current = saveQueue.current
      .then(() =>
        fetch(`/api/tailored-cv/${savedId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        }),
      )
      .then((res) => {
        if (!res.ok) throw new Error("save failed");
        queryClient.invalidateQueries({ queryKey: ["tailored-cv", savedId] });
      })
      .catch(() => toast.error(t("errors.save")));
  };

  const runAtsScore = (cv, scoreBefore) => {
    const run = ++latestScoreRun.current;
    setAtsLoading(true);
    fetch("/api/ats-score", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tailoredCV: cv, jobData }),
    })
      .then((res) => res.json())
      .then((ats) => {
        if (ats.data && run === latestScoreRun.current) {
          setAtsScore(ats.data);
          setFixGain(
            typeof scoreBefore === "number" && ats.data.score > scoreBefore
              ? ats.data.score - scoreBefore
              : 0,
          );
        }
      })
      .catch(() => {})
      .finally(() => {
        if (run === latestScoreRun.current) setAtsLoading(false);
      });
  };

  const commitTailoredCV = (updated) => {
    setTailorResult((r) => ({ ...r, tailoredCV: updated }));
    setLiveValues(null);
    persistTailoredCV({
      basics: updated.basics,
      work: updated.work,
      education: updated.education,
      certifications: updated.certifications ?? [],
      references: updated.references ?? [],
      skills: updated.skills,
    });
    runAtsScore(updated, atsScore?.score);
  };

  // Apply and undo both land here: undo is the same swap the other way round.
  const handleReviewFixes = (fixes, { undo = false } = {}) => {
    // What is on screen, so an edit the user has not saved yet is kept.
    const current = previewData;
    if (!current) return;
    const updated = applyReviewFixes(current, fixes);
    if (updated === current) return;
    commitTailoredCV(updated);
    trackEvent(undo ? "ats_review_fix_undone" : "ats_review_fix_applied", { count: fixes.length });
    if (fixes.length > 1) toast.success(t("fixApplied"));
  };

  const generateWhyThisRole = async (question) => {
    if (!tailorResult) return;
    setWhyLoading(true);
    try {
      const res = await fetch("/api/why-this-role", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tailoredCV: tailorResult.tailoredCV,
          jobData,
          companyBrief: companyBrief || null,
          question,
        }),
      });
      const json = await res.json();
      if (json.code === "PREMIUM_REQUIRED") {
        setShowUpgradeModal(true);
        return;
      }
      if (!res.ok || !json.data) {
        throw new Error(json.error || t("errors.why"));
      }
      setWhyThisRole(json.data);
      persistTailoredCV({ whyThisRole: json.data.answer });
    } catch (error) {
      toast.error(error.message);
    } finally {
      setWhyLoading(false);
    }
  };

  const handleApplyFix = async (fix) => {
    if (!tailorResult) return;
    // What is on screen, so an edit the user has not saved yet is kept.
    const current = previewData;
    setApplyingFix(fix);
    try {
      const res = await fetch("/api/ats-apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tailoredCV: current,
          jobData,
          recommendation: fix,
        }),
      });
      const json = await res.json();
      if (json.code === "PREMIUM_REQUIRED") {
        setShowUpgradeModal(true);
        return;
      }
      if (!res.ok || !json.data) {
        throw new Error(json.error || t("errors.fix"));
      }
      // Nothing in the CV supports this fix. Say why, and don't mark it applied.
      if (!json.data.changed) {
        toast(json.data.changes?.[0] || t("fixNotApplied"));
        return;
      }
      const updated = json.data.tailoredCV;
      // Highlight the job terms the CV was missing before this fix.
      const gaps = [...(atsScore?.coverage?.skillsMissing || []), ...(atsScore?.coverage?.missing || [])];
      setFixPairs(changedBullets(current, updated, gaps));
      setAppliedFixes((list) => [...list, fix]);
      trackEvent("ats_fix_applied");
      toast.success(json.data.changes?.[0] || t("fixApplied"));
      commitTailoredCV(updated);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setApplyingFix(null);
    }
  };

  const handleTabChange = (tabId) => {
    setActiveTab(tabId);
    if (
      tabId === "interview" &&
      !interviewPrep &&
      !interviewPrepLoading &&
      tailorResult
    ) {
      setInterviewPrepLoading(true);
      fetch("/api/interview-prep", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tailoredCV: tailorResult.tailoredCV,
          jobData,
          companyBrief: companyBrief || null,
        }),
      })
        .then((res) => res.json())
        .then((res) => {
          if (res.data) setInterviewPrep(res.data);
        })
        .catch(() => {})
        .finally(() => setInterviewPrepLoading(false));
    }
    // Free users get a 402 here, so opening the tab popped the paywall. They
    // see a locked Write button instead and choose to click it.
    if (tabId === "why" && session?.user?.isPremium && !whyThisRole && !whyLoading && tailorResult) {
      generateWhyThisRole();
    }
  };

  const handleExtract = (e) => {
    e.preventDefault();
    if (jobInputMode === "text") {
      if (jobText.trim().length < MIN_JOB_TEXT_CHARS) {
        toast.error(t("errors.shortText"));
        return;
      }
      extractMutation.mutate({ text: jobText.trim() });
      return;
    }
    if (!url.trim()) {
      toast.error(t("errors.noUrl"));
      return;
    }
    // A description pasted after the link is the job itself. Move it to the
    // paste box and read it, so the link does not have to be crawled.
    const pastedText = textAfterLink(url);
    if (pastedText.length >= MIN_JOB_TEXT_CHARS) {
      setUrl(url.trim().split(/\s/, 1)[0]);
      setJobInputMode("text");
      setJobText(pastedText);
      extractMutation.mutate({ text: pastedText });
      return;
    }
    extractMutation.mutate({ url: url.trim() });
  };

  function startTailor(job = jobData, replaceId) {
    trackEvent("tailor_started", {
      is_premium: Boolean(session?.user?.isPremium),
      has_match_score: Boolean(matchScore),
    });

    tailorMutation.mutate({ job, replaceId });
  }

  function handleGapAnswered(cv, answer) {
    queryClient.setQueryData(["resume"], cv);
    setCachedReferenceCV({
      basics: cv.basics,
      work: cv.work,
      education: cv.education,
      certifications: cv.certifications ?? [],
      references: cv.references ?? [],
      skills: cv.skills,
    });
    if (answer === "yes" && tailorResult) setGapAnswersWaiting(true);
  }
  const handleTailor = () => startTailor();

  const isPremium = Boolean(session?.user?.isPremium);
  const currentStep = tailorResult
    ? 3
    : jobData || extractMutation.isPending || tailorMutation.isPending
      ? 2
      : 1;
  const showJobForm = !jobData || editingJob;
  const extractDisabled =
    extractMutation.isPending ||
    (jobInputMode === "link" ? !url.trim() : jobText.trim().length < MIN_JOB_TEXT_CHARS);
  const jobDetailSummary = jobData
    ? [
        jobData.requirements?.length
          ? t("summary.requirements", { count: jobData.requirements.length })
          : null,
        jobData.keywords?.length ? t("summary.keyTerms", { count: jobData.keywords.length }) : null,
        matchScore?.globalGrade ? t("summary.grade", { grade: matchScore.globalGrade }) : null,
      ]
        .filter(Boolean)
        .join(", ")
    : "";
  const downloadIcon = isPremium ? (
    <DownloadSimpleIcon size={16} aria-hidden="true" />
  ) : (
    <CrownIcon size={16} aria-hidden="true" />
  );

  return (
    <DashboardPageShell>
      <DashboardPageHeader
        title={t("title")}
        description={jobData ? t("description") : undefined}
      />

      {!showJobForm && <StepRail current={currentStep} />}

      {/* Step 1: the job, as a form or as a summary bar once it is in. */}
      {showJobForm ? (
        // Teal's "start from job description": one narrow column, one question,
        // one button. The wide two-column layout only starts once a job is in.
        <div className="mx-auto flex w-full max-w-xl flex-col gap-6 sm:pt-4">
          <StepRail current={currentStep} />

          <DashboardPanel delay={0.1} bodyClassName="sm:p-8">
            <h2 className="font-outfit text-xl font-semibold tracking-tight text-foreground text-balance">
              {t("form.heading")}
            </h2>
            <p className="mt-1.5 text-app-body leading-6 text-ink-2">{t("form.subheading")}</p>

            <DashboardFilterPills
              className="mt-6 grid w-full grid-cols-2 sm:w-full [&>button]:justify-center"
              tabs={jobInputTabs}
              activeKey={jobInputMode}
              onChange={setJobInputMode}
            />

            <form onSubmit={handleExtract} className="mt-4 flex flex-col gap-2">
              <div className={cn("flex flex-col gap-2", jobInputMode === "link" && "sm:flex-row")}>
                {jobInputMode === "link" ? (
                  <div className="relative flex-1">
                    <LinkIcon
                      size={16}
                      className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <Input
                      type="url"
                      placeholder="https://www.linkedin.com/jobs/view/…"
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                      aria-label={t("form.urlAria")}
                      autoComplete="url"
                      spellCheck={false}
                      autoFocus
                      className="w-full ps-9 text-base sm:text-sm"
                    />
                  </div>
                ) : (
                  <Textarea
                    value={jobText}
                    onChange={(e) => setJobText(e.target.value)}
                    aria-label={t("form.textTitle")}
                    placeholder={t("form.textPlaceholder")}
                    rows={8}
                    maxLength={15000}
                    className="min-h-48 text-sm"
                  />
                )}

                <button
                  type="submit"
                  disabled={extractDisabled}
                  aria-busy={extractMutation.isPending}
                  className={cn(
                    "dashboard-primary-btn",
                    jobInputMode === "link" ? "shrink-0" : "w-full",
                  )}
                >
                  {extractMutation.isPending ? (
                    <>
                      <SpinnerGapIcon size={16} className="animate-spin" aria-hidden="true" />
                      {t("form.reading")}
                      {elapsedBadge}
                    </>
                  ) : (
                    <>
                      <PenIcon size={16} aria-hidden="true" />
                      {t("tailorCta")}
                    </>
                  )}
                </button>
              </div>

              <p className="text-xs leading-5 tabular-nums text-muted-foreground">
                {jobInputMode === "link"
                  ? t("form.linkHint")
                  : jobText.trim().length < MIN_JOB_TEXT_CHARS
                    ? t("form.minChars", { min: MIN_JOB_TEXT_CHARS })
                    : t("form.chars", { count: jobText.trim().length })}
              </p>

              {jobData && (
                <button
                  type="button"
                  onClick={() => setEditingJob(false)}
                  className="tap-target mt-1 self-start text-app-caption font-medium text-ink-2 transition-colors hover:text-ink-0"
                >
                  {t("form.keepJob")}
                </button>
              )}
            </form>
          </DashboardPanel>

          {/* Recent links as rows, like Teal's recent resumes. One click fills the field. */}
          {jobInputMode === "link" && recentUrls.length > 0 && !jobData && (
            <section className="flex flex-col gap-2">
              <h3 className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                <ClockCounterClockwiseIcon size={16} aria-hidden="true" />
                {t("form.recentTitle")}
              </h3>
              <ul className="dashboard-card divide-y divide-line overflow-hidden rounded-plate">
                {recentUrls.map((item) => (
                  <li key={item.url}>
                    <button
                      type="button"
                      onClick={() => setUrl(item.url)}
                      title={item.url}
                      className="flex w-full items-center gap-3 px-4 py-3 text-start transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink-0"
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-2 text-foreground">
                        <BriefcaseIcon size={16} aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-foreground">
                          {item.title || item.url}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">{hostOf(item.url)}</span>
                      </span>
                      <ArrowRightIcon size={16} className="shrink-0 text-muted-foreground rtl:-scale-x-100" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      ) : (
        /* Rides along while you scroll so the job, its grade and the primary
           action stay in view under a long requirements list. */
        <div className="sticky top-14 z-10 -mx-3 border-b border-line bg-surface-0/95 px-3 py-2 backdrop-blur-md sm:top-16 sm:-mx-6 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="hidden size-9 shrink-0 items-center justify-center rounded-full bg-surface-2 text-foreground sm:flex">
              <BriefcaseIcon size={20} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-foreground">
                {jobData.title || t("bar.fallbackTitle")}
              </p>
              <p className="truncate text-xs leading-5 text-muted-foreground">
                {jobData.company ||
                  (jobLink || t("bar.pasted"))}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {matchScoreLoading ? (
                <span className="text-xs font-medium text-muted-foreground">{t("bar.scoring")}</span>
              ) : (
                <GradeBadge grade={matchScore?.globalGrade} />
              )}
              {tailorResult && (
                <AtsScoreChip
                  score={atsScore?.score}
                    preScore={preAtsScore?.score}
                  loading={atsLoading}
                  onClick={() => handleTabChange("ats")}
                />
              )}
              <button
                type="button"
                onClick={() => setEditingJob(true)}
                className="dashboard-secondary-btn dashboard-secondary-btn-sm"
                aria-label={t("bar.changeJob")}
              >
                <PencilSimpleIcon size={16} aria-hidden="true" />
                <span className="hidden sm:inline">{t("bar.changeJob")}</span>
              </button>
              {/* On lg the call to action sits in the sticky right column, so
                  the bar only carries it where that column stacks below. */}
              {!tailorResult && (
                <button
                  type="button"
                  onClick={handleTailor}
                  disabled={tailorMutation.isPending}
                  aria-busy={tailorMutation.isPending}
                  className="dashboard-primary-btn dashboard-primary-btn-sm lg:hidden"
                >
                  {tailorMutation.isPending ? (
                    <>
                      <SpinnerGapIcon size={14} className="animate-spin" aria-hidden="true" />
                      {t("tailoring")}
                      {elapsedBadge}
                    </>
                  ) : (
                    <>
                      <PenIcon size={14} aria-hidden="true" />
                      {t("tailorCta")}
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Step 2: requirements on the left, match and the call to action on the right. */}
      {jobData && (
        <div ref={tailorRef} className="flex flex-col gap-4">
          {tailorResult && (
            <DashboardPanel pad={false}>
              <div className="dashboard-row-pad flex items-center gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-2 text-foreground">
                  <ListChecksIcon size={20} aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {t("details.title")}
                  </p>
                  <p className="truncate text-xs tabular-nums text-muted-foreground">
                    {jobDetailSummary || t("details.fallback")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowJobDetails((open) => !open)}
                  aria-expanded={showJobDetails}
                  className="dashboard-secondary-btn dashboard-secondary-btn-sm shrink-0"
                >
                  {showJobDetails ? t("details.hide") : t("details.show")}
                  {showJobDetails ? (
                    <CaretUpIcon size={14} aria-hidden="true" />
                  ) : (
                    <CaretDownIcon size={14} aria-hidden="true" />
                  )}
                </button>
              </div>
            </DashboardPanel>
          )}

          {(!tailorResult || showJobDetails) && (
            <div className="grid items-start gap-4 lg:grid-cols-12">
              <Rise className="min-w-0 lg:col-span-7">
                <JobRequirementsCard
                  data={jobData}
                  jobUrl={jobLink}
                  referenceCV={cachedReferenceCV}
                  matchGrade={matchScore?.globalGrade}
                  matchLoading={matchScoreLoading}
                  evidence={evidence}
                  evidenceLoading={evidenceLoading}
                />
              </Rise>
              <div className="flex min-w-0 flex-col gap-4 lg:col-span-5 lg:sticky lg:top-32">
                {!tailorResult && (
                  <DashboardPanel delay={0.05}>
                    <DashboardPanelHeader
                      title={t("cta.title")}
                      description={
                        tailorMutation.isPending
                          ? `${t("cta.pending")} ${t("cta.elapsed", { seconds: tailorSeconds })}`
                          : t("cta.description")
                      }
                    />
                    {/* ponytail: one figure for the whole request; tailor has no real stages to map more onto. */}
                    {tailorMutation.isPending && (
                      <Rebuild
                        play
                        intensity={0.6}
                        aria-hidden="true"
                        className="mx-auto mt-4 w-full max-w-56 [--hairline-plate:var(--landing-surface)]"
                      />
                    )}
                    {/* Anticipation: the real starting score, so the result answers a question. */}
                    {tailorMutation.isPending && typeof preAtsScore?.score === "number" && (
                      <p className="mt-3 text-center text-sm text-muted-foreground">
                        {t("result.peakBefore", { score: preAtsScore.score })}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={handleTailor}
                      disabled={tailorMutation.isPending}
                      aria-busy={tailorMutation.isPending}
                      className="dashboard-primary-btn mt-4 w-full"
                    >
                      {tailorMutation.isPending ? (
                        <>
                          <SpinnerGapIcon size={16} className="animate-spin" aria-hidden="true" />
                          {t("tailoring")}
                        </>
                      ) : (
                        <>
                          <PenIcon size={16} aria-hidden="true" />
                          {t("tailorCta")}
                        </>
                      )}
                    </button>
                  </DashboardPanel>
                )}
                {!tailorResult && (
                  <GapQuestionsCard
                    referenceCV={cachedReferenceCV}
                    jobData={jobData}
                    confirmations={referenceCVRecord?.confirmations}
                    onAnswered={handleGapAnswered}
                  />
                )}
                {!tailorResult && <CvHealthCard report={preAtsScore} delay={0.08} />}
                {(!isPremium || matchScoreLoading || matchScore) && (
                  <Rise delay={0.1}>
                    <JobMatchScoreCard
                      scoreData={matchScore}
                      isLoading={matchScoreLoading}
                      locked={!isPremium}
                    />
                  </Rise>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Step 3: the result. Editor left, preview right, the same as My CV. */}
      {tailorResult && (
        <Rise className="flex flex-col gap-3">
          {/* The peak of this flow: what tailoring actually changed, in real
              numbers from the tailor response and the two ATS runs. */}
          {(() => {
            // Reveal in sequence: the score climbs from where it was, then the keywords land.
            const scored = typeof preAtsScore?.score === "number" && typeof atsScore?.score === "number";
            const change = scored ? atsScore.score - preAtsScore.score : 0;
            const gained = change > 0;
            const keywords = tailorResult.keywordsInjected?.length ?? 0;
            if (!scored && !keywords) return null;
            return (
              <div className={cn("flex flex-col gap-1 rounded-plate", gained && "peak-glow")}>
                {scored && (
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="text-xs font-medium text-muted-foreground">{t("result.peakLabel")}</span>
                    <span className="sr-only">
                      {t.rich("result.peakScore", { preScore: preAtsScore.score, score: () => atsScore.score })}
                    </span>
                    <span aria-hidden="true" className="flex items-baseline gap-2 text-2xl font-bold text-ink-0">
                      <span className="text-muted-foreground">{preAtsScore.score}</span>
                      <ArrowRightIcon size={18} className="self-center text-muted-foreground rtl:-scale-x-100" />
                      <AnimatedNumber from={preAtsScore.score} value={atsScore.score} className={gained ? "text-[var(--landing-success)]" : undefined} />
                      {gained && (
                        <span className="landing-rise-delayed rounded-full bg-[var(--landing-success)]/10 px-2 py-0.5 text-xs font-semibold text-[var(--landing-success)]">
                          +{change}
                        </span>
                      )}
                    </span>
                  </div>
                )}
                {keywords > 0 && (
                  <Rise delay={gained ? 0.35 : 0}>
                    <p className="flex items-center gap-2 text-sm font-medium text-ink-0">
                      <CheckCircleIcon size={20} weight="fill" className="text-[var(--landing-success)]" aria-hidden="true" />
                      {t("result.peakKeywords", { count: keywords })}
                    </p>
                  </Rise>
                )}
              </div>
            );
          })()}
          {/* One row when everything fits at full width. When it does not, the
              actions wrap below the tabs instead of squeezing them. */}
          <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
            <div className="flex min-w-0 max-w-full items-center">
              <DashboardTabBar
                tabs={resultTabs}
                activeTab={activeTab}
                onTabChange={handleTabChange}
                ariaLabel={t("result.sectionsAria")}
              />
            </div>
            {(activeTab === "cv" || activeTab === "letter") && (
              <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center">
                {activeTab === "cv" && (
                  <AtsScoreChip
                    className="self-start sm:self-center"
                    score={atsScore?.score}
                    preScore={preAtsScore?.score}
                    loading={atsLoading}
                    onClick={() => handleTabChange("ats")}
                  />
                )}
                <button
                  type="button"
                  onClick={() => setLinkedInModalOpen(true)}
                  className="dashboard-secondary-btn dashboard-secondary-btn-sm"
                >
                  <LinkedinLogoIcon size={16} aria-hidden="true" />
                  {t("result.linkedin")}
                </button>
                <WordButton className="dashboard-secondary-btn-sm" onClick={() => handleDownload(activeTab, "word")} />
                <DownloadButton
                  className="h-control-sm w-full sm:w-auto"
                  label={activeTab === "cv" ? t("result.downloadPdf") : t("result.downloadLetter")}
                  idleIcon={downloadIcon}
                  onDownload={() => handleDownload(activeTab)}
                />
                {!isPremium && SHOW_SINGLE && pricing.single ? (
                  <span className="self-center text-xs text-muted-foreground">
                    {t("result.downloadFrom", { price: pricing.single.price })}
                  </span>
                ) : null}
              </div>
            )}
          </div>

          {activeTab === "cv" && (
            <>
              <BeforeAfterCard pairs={bulletPairs} droppedSkills={tailorResult?.droppedSkills} rewrite={tailorResult?.rewrite} />
              <GapQuestionsCard
                referenceCV={cachedReferenceCV}
                jobData={jobData}
                confirmations={referenceCVRecord?.confirmations}
                onAnswered={handleGapAnswered}
                answersWaiting={gapAnswersWaiting}
                onRetailor={savedId ? () => startTailor(jobData, savedId) : undefined}
                retailoring={tailorMutation.isPending}
              />
              <DashboardTabBar
                ariaLabel={t("mobileTabs.ariaLabel")}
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
                  {savedId && (
                    <ResumeForm
                      // ResumeForm reads initialData once, so remount after an
                      // ATS fix or the form would save its stale values over it.
                      key={`${savedId}-${tailorRuns}-${appliedFixes.length}`}
                      initialData={tailorResult.tailoredCV}
                      saveEndpoint={`/api/tailored-cv/${savedId}`}
                      saveMethod="PUT"
                      queryKey={["tailored-cv", savedId]}
                      saveButtonLabel={t("result.saveTailored")}
                      onValuesChange={handleValuesChange}
                      lockWork={!isPremium}
                      onUnlock={() => {
                        setUpgradeModalContext("download");
                        setShowUpgradeModal(true);
                      }}
                      onSaved={(data) => {
                        setTailorResult((r) => ({ ...r, tailoredCV: data }));
                        setLiveValues(null);
                        // Free accounts hold a shortened copy, which would score wrong.
                        if (isPremium) runAtsScore(data);
                      }}
                    />
                  )}
                </div>

                <div
                  className={cn(
                    "min-w-0 lg:col-span-5",
                    mobileTab === "edit" && "hidden lg:block",
                  )}
                >
                  <aside className="dashboard-card overflow-hidden rounded-plate lg:sticky lg:top-32">
                    <div className="flex items-center justify-between gap-3 border-b border-line px-3 py-3">
                      <div className="w-48 min-w-0 shrink-0 sm:w-56">
                        <TemplatePicker
                          value={selectedTemplate}
                          onChange={handleTemplateChange}
                          style={selectedTemplateStyle}
                          onStyleChange={handleTemplateStyleChange}
                          data={previewData}
                        />
                      </div>
                      <p className="truncate text-xs text-muted-foreground">
                        {savedId ? t("result.liveUpdates") : t("mobileTabs.preview")}
                      </p>
                    </div>
                    <div className="bg-white">
                      <PreviewUnlockGate
                        locked={!isPremium}
                        onUnlock={() => {
                          setUpgradeModalContext("download");
                          setShowUpgradeModal(true);
                        }}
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
                    {tailorResult.keywordsInjected?.length > 0 && (
                      <div className="border-t border-line px-4 py-3">
                        <p className="text-xs font-medium text-muted-foreground">
                          {t("result.keywordsAdded")}
                        </p>
                        <ul className="mt-2 flex flex-wrap gap-2">
                          {tailorResult.keywordsInjected.map((k, i) => (
                            <li
                              key={`${k.keyword}-${i}`}
                              title={k.location}
                              className="inline-flex cursor-help items-center rounded-full border border-[var(--dash-line)] bg-[var(--landing-success-soft)] px-2 py-1 text-xs font-medium text-[var(--landing-success)]"
                            >
                              {k.keyword}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </aside>
                </div>
              </div>
            </>
          )}
          {activeTab === "letter" && (
            <PreviewUnlockGate
              locked={!isPremium}
              onUnlock={() => {
                setUpgradeModalContext("download");
                setShowUpgradeModal(true);
              }}
            >
              <CoverLetterCard
                content={tailorResult.coverLetter}
                cv={tailorResult.tailoredCV}
                jobTitle={jobData?.title}
                fontStack={getTemplateFontOption(selectedTemplateStyle.font).stack}
              />
            </PreviewUnlockGate>
          )}
          {activeTab === "ats" && (
            <>
              <BeforeAfterCard pairs={fixPairs} titleKey="fixTitle" />
              <ATSScoreCard
                atsData={atsScore}
                isLoading={atsLoading}
                cv={previewData}
                jobData={jobData}
                review={reviewMutation}
                onReviewFixes={handleReviewFixes}
                preScore={preAtsScore?.score}
                preParts={preAtsScore?.parts}
                onApplyFix={handleApplyFix}
                locked={!isPremium}
                applyingFix={applyingFix}
                appliedFixes={appliedFixes}
                fixGain={fixGain}
              />
            </>
          )}
          {activeTab === "why" && (
            <WhyThisRoleCard
              answer={whyThisRole?.answer ?? ""}
              question={whyThisRole?.question}
              isLoading={whyLoading}
              locked={!isPremium}
              onGenerate={generateWhyThisRole}
              onSave={
                savedId
                  ? (text) => {
                      // Held in state too, so leaving the tab does not throw
                      // away what the user edited.
                      setWhyThisRole((w) => ({ ...w, answer: text }));
                      persistTailoredCV({ whyThisRole: text });
                      toast.success(t("answerSaved"));
                    }
                  : undefined
              }
            />
          )}
          {activeTab === "research" && (
            <CompanyResearchCard brief={companyBrief} isLoading={companyBriefLoading} />
          )}
          {activeTab === "interview" && (
            <InterviewPrepCard
              prepData={interviewPrep}
              isLoading={interviewPrepLoading}
              jobTitle={jobData?.title}
              jobCompany={jobData?.company}
            />
          )}

          {/* The ending, after the result itself: one step to apply, one job
              to do next. Secondary buttons, so Download stays the one primary
              action on this screen. */}
          <section aria-labelledby="what-next-title" className="mt-2 flex flex-col gap-2">
            <h2 id="what-next-title" className="text-xs font-medium text-muted-foreground">
              {tNext("title")}
            </h2>
            <div className="grid items-stretch gap-3 lg:grid-cols-2">
              {savedId && <MarkAppliedCard state={markAppliedState} jobUrl={tailoredUrl} />}
              <NextMatchCard excludeUrl={tailoredUrl} onPasteAnother={startOver} />
            </div>
          </section>
        </Rise>
      )}

      <LinkedInOutreachModal
        open={linkedInModalOpen}
        onClose={() => setLinkedInModalOpen(false)}
        tailoredCV={tailorResult?.tailoredCV}
        jobData={jobData}
        companyBrief={companyBrief}
      />
      <UpgradePromptModal
        open={showUpgradeModal}
        onClose={() => setShowUpgradeModal(false)}
        context={upgradeModalContext}
        job={jobData}
        cvId={savedId}
        stats={{
          keywordsAdded: tailorResult?.keywordsInjected?.length ?? 0,
          grade: matchScore?.globalGrade ?? null,
        }}
      />
    </DashboardPageShell>
  );
}

// Keyed on the job link, so following "Tailor this one next" from this page
// starts a fresh tailor instead of keeping the old result.
function TailorForUrl() {
  const url = useSearchParams().get("url") ?? "";
  return <Tailor key={url} />;
}

export default function TailorPage() {
  return (
    <Suspense fallback={<Loader />}>
      <TailorForUrl />
    </Suspense>
  );
}
