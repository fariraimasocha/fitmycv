"use client";

import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTranslations } from "next-intl";
import {
  ArrowSquareOutIcon,
  CopyIcon,
  DownloadSimpleIcon,
  IdentificationCardIcon,
  PaperPlaneTiltIcon,
  SpinnerGapIcon,
} from "@phosphor-icons/react";
import { detectAts } from "@/lib/ats-detect";
import { FormAnswers } from "./FormAnswers";
import { SavedAnswers } from "./SavedAnswers";
import { requestJson } from "@/lib/request-json";
import { printDocument } from "@/utils/print-document";
import { buildPdfFilename } from "@/utils/pdf-filename";
import { DEFAULT_TEMPLATE, getTemplateDefaultStyle } from "@/utils/cv-templates/metadata";
import { normalizeTemplateStyle } from "@/utils/cv-templates/style";

// The ATS hint only needs to differ where the form really differs. Everything
// else gets one honest generic line.
const KNOWN_ATS = ["greenhouse", "lever", "workday", "ashby"];

function resumeData(cv) {
  return {
    basics: cv?.basics ?? {},
    work: cv?.work ?? [],
    education: cv?.education ?? [],
    certifications: cv?.certifications ?? [],
    references: cv?.references ?? [],
    skills: cv?.skills ?? [],
  };
}

/**
 * Everything needed to finish a form application by hand: the tailored CV as a
 * PDF, the cover letter and contact details on the clipboard, the posting one
 * click away, and a note that the inbox will track the reply. Shown only while
 * the application is still Saved.
 */
export function SubmissionPack({ application }) {
  const t = useTranslations("dashboard.appComponents.pack");
  const cvQuery = useQuery({
    queryKey: ["tailored-cv", application.tailoredCVId],
    queryFn: () => requestJson(`/api/tailored-cv/${application.tailoredCVId}`),
    enabled: Boolean(application.tailoredCVId),
  });
  const resumeQuery = useQuery({
    queryKey: ["resume"],
    queryFn: () => requestJson("/api/resume"),
  });

  const cv = cvQuery.data;
  const template = resumeQuery.data?.template ?? DEFAULT_TEMPLATE;
  const style = normalizeTemplateStyle(
    resumeQuery.data?.templateStyle ?? getTemplateDefaultStyle(template)
  );
  const vendor = detectAts(application.jobUrl);
  const hintKey = KNOWN_ATS.includes(vendor?.id) ? vendor.id : "generic";

  const copy = async (text, message) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      toast.success(message);
    } catch {
      toast.error(t("copyFailed"));
    }
  };

  const contactText = cv
    ? [
        cv.basics?.name,
        cv.basics?.email,
        cv.basics?.phone,
        cv.basics?.location,
        ...(cv.basics?.profiles ?? []).map((profile) => profile?.url),
      ]
        .filter(Boolean)
        .join("\n")
    : "";

  const downloadCv = () => {
    if (!cv) return;
    const result = printDocument({
      kind: "cv",
      data: resumeData(cv),
      template,
      style,
      filename: buildPdfFilename(cv.basics?.name, "cv", application.jobTitle),
    });
    if (result === "blocked") toast.error(t("popupBlocked"));
    else if (result === "storage") toast.error(t("storageFailed"));
  };

  return (
    <section
      aria-labelledby="submission-pack-title"
      className="flex flex-col gap-3 rounded-plate border border-[var(--landing-accent-line)] bg-[var(--landing-accent-soft)] p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3
            id="submission-pack-title"
            className="flex items-center gap-2 font-outfit text-sm font-semibold text-foreground"
          >
            <PaperPlaneTiltIcon
              size={16}
              className="shrink-0 text-[var(--landing-accent)]"
              aria-hidden="true"
            />
            {t("title")}
          </h3>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">{t("description")}</p>
        </div>
        {vendor && (
          <span className="inline-flex h-6 shrink-0 items-center rounded-full border border-line bg-surface-1 px-2 text-xs font-medium text-ink-2">
            {vendor.name}
          </span>
        )}
      </div>

      <p className="text-xs leading-5 text-ink-2">{t(`ats.${hintKey}`)}</p>

      {cvQuery.isError ? (
        <p className="text-xs text-muted-foreground">{t("loadError")}</p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <a
          href={application.jobUrl}
          target="_blank"
          rel="noreferrer"
          className="dashboard-primary-btn dashboard-primary-btn-sm"
        >
          <ArrowSquareOutIcon size={14} aria-hidden="true" />
          {t("openPosting")}
        </a>
        <button
          type="button"
          onClick={downloadCv}
          disabled={!cv}
          className="dashboard-secondary-btn dashboard-secondary-btn-sm"
        >
          {cvQuery.isLoading ? (
            <SpinnerGapIcon size={14} className="animate-spin" aria-hidden="true" />
          ) : (
            <DownloadSimpleIcon size={14} aria-hidden="true" />
          )}
          {t("downloadCv")}
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => copy(cv?.coverLetter, t("letterCopied"))}
          disabled={!cv?.coverLetter}
          className="dashboard-secondary-btn dashboard-secondary-btn-sm"
        >
          <CopyIcon size={14} aria-hidden="true" />
          {t("copyLetter")}
        </button>
        <button
          type="button"
          onClick={() => copy(contactText, t("detailsCopied"))}
          disabled={!contactText}
          className="dashboard-secondary-btn dashboard-secondary-btn-sm"
        >
          <IdentificationCardIcon size={14} aria-hidden="true" />
          {t("copyDetails")}
        </button>
      </div>

      <FormAnswers application={application} />
      <SavedAnswers />

      <p className="border-t border-line pt-3 text-xs leading-5 text-ink-3">{t("trackNote")}</p>
    </section>
  );
}
