"use client";

import { ENTER } from "@/lib/motion";
import { useState, useCallback, useEffect, useRef } from "react";
import { motion, useReducedMotion } from "motion/react";
import { toast } from "sonner";
import { useTranslations } from "next-intl";
import {
  UploadSimpleIcon,
  FileTextIcon,
  XIcon,
  CheckCircleIcon,
} from "@phosphor-icons/react";
import UploadProgress from "@/components/UploadProgress";
import { uploadResumeWithProgress } from "@/utils/upload-resume";
import { trackEvent } from "@/lib/analytics";
import { takeCvHandoff } from "@/lib/ats-handoff";

function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** "Or paste your CV text": a link until opened, then a textarea. */
function PasteFallback({ open, value, onChange, onOpen }) {
  const t = useTranslations("tailor.upload");
  if (!open) {
    return (
      <button
        type="button"
        onClick={onOpen}
        className="text-xs font-medium text-[var(--landing-ink-soft)] underline underline-offset-4 hover:text-[var(--landing-ink)]"
      >
        {t("pasteToggle")}
      </button>
    );
  }
  return (
    <div className="space-y-2">
      <label htmlFor="resume-paste" className="text-sm font-medium text-[var(--landing-ink)]">
        {t("pasteLabel")}
      </label>
      <textarea
        id="resume-paste"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={8}
        placeholder={t("pastePlaceholder")}
        className="w-full rounded-md border border-[var(--landing-line)] bg-white p-3 text-sm text-[var(--landing-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
      />
    </div>
  );
}

export default function ResumeUpload({ onParsed }) {
  const t = useTranslations("tailor.upload");
  const reduceMotion = useReducedMotion();
  const [file, setFile] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isComplete, setIsComplete] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pastedText, setPastedText] = useState("");
  const [progressState, setProgressState] = useState({
    progress: 0,
    stage: "preparing",
    label: "Preparing your file",
  });
  const inputRef = useRef(null);

  // A free tool already read this visitor's CV: put it in the paste box so
  // sign-up skips the PDF upload. Read after mount, the server has no storage.
  useEffect(() => {
    const handoff = takeCvHandoff();
    if (!handoff) return;
    /* eslint-disable react-hooks/set-state-in-effect -- one-time read of the sessionStorage handoff on mount */
    setPastedText(handoff.cvText);
    setPasteOpen(true);
    /* eslint-enable react-hooks/set-state-in-effect */
    trackEvent("cv_handoff_consumed", { source: handoff.source ?? null, chars: handoff.cvText.length });
  }, []);

  const openFilePicker = useCallback(() => {
    if (!isUploading) inputRef.current?.click();
  }, [isUploading]);

  const handleDrag = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    if (isUploading) return;
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  }, [isUploading]);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (isUploading) return;

    const droppedFile = e.dataTransfer.files?.[0];
    if (droppedFile?.type === "application/pdf") {
      setFile(droppedFile);
      setIsComplete(false);
    } else {
      toast.error(t("pdfOnlyError"));
    }
  }, [isUploading, t]);

  const handleFileChange = (e) => {
    const selected = e.target.files?.[0];
    if (selected) {
      setFile(selected);
      setIsComplete(false);
    }
  };

  const pasting = pasteOpen && pastedText.trim().length > 0;

  const handleUpload = async () => {
    if ((!file && !pasting) || isUploading) return;

    setIsUploading(true);
    setIsComplete(false);
    setProgressState({
      progress: 0,
      stage: "preparing",
      label: "Preparing your file",
    });

    try {
      const result = await uploadResumeWithProgress(
        pasting ? { text: pastedText } : { file },
        setProgressState
      );
      setIsComplete(true);
      trackEvent("resume_uploaded", pasting
        ? { source: "paste", chars: pastedText.length }
        : { source: "pdf", file_size_bytes: file.size });
      onParsed({ ...result.data, rawText: result.rawText });
      // The upload route empties a date the CV text does not back up.
      const undated = (result.data.work || []).filter((role) => !role.startDate).length;
      if (undated) toast.warning(t("missingDates", { count: undated }), { duration: 12000 });
    } catch (error) {
      trackEvent("resume_upload_failed", {
        source: pasting ? "paste" : "pdf",
        error: error.message,
      });
      toast.error(error.message || t("uploadError"));
      // A scanned or odd PDF fails the same way every time, so offer paste.
      setPasteOpen(true);
      setProgressState({
        progress: 0,
        stage: "preparing",
        label: "Preparing your file",
      });
    } finally {
      setIsUploading(false);
    }
  };

  const removeFile = () => {
    if (isUploading) return;
    setFile(null);
    setIsComplete(false);
  };

  return (
    <motion.div
      className="space-y-4"
      initial={reduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={ENTER}
    >
      {!isUploading && !isComplete && (
        <div
          role="button"
          tabIndex={0}
          onClick={openFilePicker}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              openFilePicker();
            }
          }}
          onDragEnter={handleDrag}
          onDragLeave={handleDrag}
          onDragOver={handleDrag}
          onDrop={handleDrop}
          className={`relative flex min-h-60 cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed p-6 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--landing-ink)] sm:p-8 ${
            dragActive
              ? "border-[var(--landing-accent)] bg-[var(--landing-primary-soft)]"
              : "border-[var(--landing-line)] hover:border-[var(--dash-muted)] hover:bg-[var(--landing-paper-soft)]"
          }`}
        >
          <span className="mb-4 flex size-14 items-center justify-center rounded-full bg-[var(--landing-accent-soft)] text-[var(--landing-accent-dark)]">
            <UploadSimpleIcon size={26} aria-hidden="true" />
          </span>
          <p className="font-outfit text-base font-medium text-[var(--landing-ink)]">
            {t("dropHere")}
          </p>
          <p className="mt-1 text-xs text-[var(--landing-ink-soft)]">{t("or")}</p>
          <span className="dashboard-secondary-btn dashboard-secondary-btn-sm mt-3">
            {t("browse")}
          </span>
          <input
            ref={inputRef}
            id="resume-file-input"
            type="file"
            accept=".pdf"
            onChange={handleFileChange}
            className="sr-only"
            aria-describedby="resume-file-hint"
          />
          <p id="resume-file-hint" className="mt-3 text-xs text-[var(--landing-ink-soft)]">
            {t("hint")}
          </p>
        </div>
      )}

      {file && !isUploading && !isComplete && (
        <div className="flex items-center gap-3 rounded-lg border border-[var(--landing-line)] px-4 py-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--landing-accent-soft)] text-[var(--landing-accent-dark)]">
            <FileTextIcon size={20} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-[var(--landing-ink)]">
              {file.name}
            </p>
            <p className="text-xs text-[var(--landing-ink-soft)]">
              {formatFileSize(file.size)}
            </p>
          </div>
          <button
            type="button"
            onClick={removeFile}
            className="flex size-control-sm shrink-0 items-center justify-center rounded-md text-[var(--landing-ink-soft)] transition-colors hover:bg-[var(--landing-paper-soft)] hover:text-[var(--landing-ink)] focus-visible:outline-2 focus-visible:outline-[var(--landing-ink)]"
            aria-label={t("removeFile")}
          >
            <XIcon size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      {!isUploading && !isComplete && (
        <PasteFallback
          open={pasteOpen}
          value={pastedText}
          onChange={setPastedText}
          onOpen={() => setPasteOpen(true)}
        />
      )}

      {isUploading && (
        <UploadProgress
          progress={progressState.progress}
          stage={progressState.stage}
        />
      )}

      {isComplete && (
        <div className="flex items-center gap-3 rounded-lg bg-[var(--landing-success-soft)] px-4 py-3 text-[var(--landing-success)]">
          <CheckCircleIcon size={20} weight="fill" className="shrink-0" aria-hidden="true" />
          <div>
            <p className="text-sm font-semibold">{t("doneTitle")}</p>
            <p className="text-xs opacity-80">{t("doneBody")}</p>
          </div>
        </div>
      )}

      {!isUploading && !isComplete && (
        <button
          type="button"
          onClick={handleUpload}
          disabled={!file && !pasting}
          className="dashboard-primary-btn w-full"
        >
          <UploadSimpleIcon size={16} aria-hidden="true" />
          {t("submit")}
        </button>
      )}
    </motion.div>
  );
}
