"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLineDownIcon, CheckIcon, FileDocIcon, SpinnerGapIcon } from "@phosphor-icons/react";

import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { cn } from "@/lib/utils";

const ICON_LAYER =
  "absolute inset-0 grid place-items-center transition-opacity duration-250 ease-out motion-reduce:transition-none";
const LABEL_LAYER =
  "col-start-1 row-start-1 whitespace-nowrap text-start transition-opacity ease-out motion-reduce:transition-none";

/**
 * Download button with an idle -> downloading -> done phase animation.
 * `onDownload` may return false to cancel the animation (e.g. we showed an
 * upgrade modal instead of downloading), or the failure reason printDocument
 * returns ("blocked", "storage") to show an error instead of "Downloaded".
 */
export function DownloadButton({
  className,
  label: labelProp,
  downloadingLabel: downloadingLabelProp,
  doneLabel: doneLabelProp,
  idleIcon,
  downloadMs = 1400,
  resetMs = 1800,
  onDownload,
  ...props
}) {
  const t = useTranslations("tailor.downloadButton");
  const label = labelProp ?? t("label");
  const downloadingLabel = downloadingLabelProp ?? t("downloading");
  const doneLabel = doneLabelProp ?? t("done");
  const [phase, setPhase] = useState("idle");
  const timerRef = useRef(null);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const schedule = (fn, ms) => {
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(fn, ms);
  };

  const handleClick = () => {
    if (phase !== "idle") return;
    const result = onDownload?.();
    if (result === false) return;
    if (result === "blocked" || result === "storage") {
      toast.error(t(`errors.${result}`));
      return;
    }

    setPhase("downloading");
    schedule(() => {
      setPhase("done");
      schedule(() => setPhase("idle"), resetMs);
    }, downloadMs);
  };

  const idle = phase === "idle";
  const downloading = phase === "downloading";
  const done = phase === "done";

  return (
    <button
      type="button"
      data-phase={phase}
      aria-busy={downloading || undefined}
      onClick={handleClick}
      className={cn(
        "inline-flex h-control shrink-0 items-center justify-center gap-2 rounded-md px-4 font-outfit text-sm font-semibold outline-none select-none",
        "transition-[background-color,color,transform] duration-250 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none",
        "focus-visible:ring-[3px] focus-visible:ring-ring/50",
        idle && "cursor-pointer bg-foreground text-background hover:opacity-90 active:scale-[0.96]",
        downloading && "cursor-default bg-foreground/70 text-background",
        done && "cursor-default bg-[var(--landing-success)] text-white",
        className
      )}
      {...props}
    >
      <span className="sr-only" aria-live="polite">
        {downloading ? downloadingLabel : done ? doneLabel : ""}
      </span>

      <span className="relative size-4 shrink-0">
        <span aria-hidden className={cn(ICON_LAYER, idle ? "opacity-100" : "opacity-0")}>
          {idleIcon ?? <ArrowLineDownIcon size={16} />}
        </span>
        <span aria-hidden className={cn(ICON_LAYER, downloading ? "opacity-100" : "opacity-0")}>
          <SpinnerGapIcon size={16} className="animate-spin motion-reduce:animate-none" />
        </span>
        <span aria-hidden className={cn(ICON_LAYER, done ? "opacity-100" : "opacity-0")}>
          <CheckIcon size={16} />
        </span>
      </span>

      <span className="grid">
        {[
          [label, idle],
          [downloadingLabel, downloading],
          [doneLabel, done],
        ].map(([text, active], i) => (
          <span
            key={i}
            aria-hidden={!active}
            className={cn(
              LABEL_LAYER,
              active ? "opacity-100 duration-250 delay-200" : "opacity-0 duration-150"
            )}
          >
            {text}
          </span>
        ))}
      </span>
    </button>
  );
}

/** The same document as an editable Word file. Always beside a PDF download. */
export function WordButton({ className, ...props }) {
  const t = useTranslations("tailor.downloadButton");
  return (
    <button type="button" className={cn("dashboard-secondary-btn", className)} {...props}>
      <FileDocIcon size={16} aria-hidden="true" />
      {t("word")}
    </button>
  );
}
