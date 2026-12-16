"use client";

import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowSquareOutIcon,
  BookmarkSimpleIcon,
  CheckCircleIcon,
  LockSimpleIcon,
  MapPinIcon,
  SparkleIcon,
} from "@phosphor-icons/react";
import { DashboardPanel, DashboardPanelHeader } from "./DashboardPanel";
import { trackEvent } from "@/lib/analytics";
import { cn } from "@/lib/utils";

const MATCH_COUNT = 12;

async function fetchCvMatches() {
  const res = await fetch(`/api/matches/cv?n=${MATCH_COUNT}`);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || "Couldn't load matching jobs.");
  return json;
}

function SkillChips({ matched, missing }) {
  if (!matched?.length && !missing?.length) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {matched.map((skill) => (
        <span
          key={`m-${skill}`}
          className="rounded-full border border-line px-2 py-0.5 text-[11px] font-medium text-ink-1"
        >
          {skill}
        </span>
      ))}
      {missing.map((skill) => (
        <span
          key={`x-${skill}`}
          className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] text-ink-3"
        >
          Gap: {skill}
        </span>
      ))}
    </div>
  );
}

function MatchRow({ job, saved, saving, onSave }) {
  const fitLabel =
    job.fit > 0 && job.basis === "description"
      ? `${job.fit}% match`
      : job.fit > 0
        ? "Matches your CV"
        : null;
  // Some postings list hundreds of offices. Show the first one.
  const location = job.location?.split(";")[0].trim();

  return (
    <li className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:gap-4">
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          <p className="line-clamp-2 min-w-0 flex-1 text-app-label font-semibold leading-snug text-ink-0">
            {job.title}
          </p>
          {fitLabel && (
            <span className="shrink-0 rounded-full bg-[var(--dash-success-soft)] px-2 py-0.5 text-app-caption font-semibold tabular-nums text-[var(--dash-success)]">
              {fitLabel}
            </span>
          )}
        </div>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-app-caption text-ink-3">
          {job.locked ? (
            <span className="inline-flex items-center gap-1">
              <LockSimpleIcon size={12} aria-hidden="true" />
              Company hidden
            </span>
          ) : (
            job.company && <span>{job.company}</span>
          )}
          {location && (
            <span className="flex min-w-0 max-w-full items-center gap-1" title={job.location}>
              <MapPinIcon className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{location}</span>
            </span>
          )}
          {job.salary && <span>{job.salary}</span>}
        </p>
        <SkillChips matched={job.matched} missing={job.missing} />
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {job.locked ? (
          <Link
            href="/dashboard/upgrade"
            onClick={() => trackEvent("cv_match_clicked", { action: "unlock" })}
            className="dashboard-secondary-btn dashboard-secondary-btn-sm tap-target"
          >
            <LockSimpleIcon size={16} aria-hidden="true" />
            Unlock
          </Link>
        ) : (
          <>
            {job.applyUrl && (
              <>
                <Link
                  href={`/dashboard/tailor?url=${encodeURIComponent(job.applyUrl)}&auto=1`}
                  onClick={() => trackEvent("cv_match_clicked", { action: "tailor" })}
                  className="dashboard-primary-btn dashboard-primary-btn-sm tap-target"
                >
                  <SparkleIcon size={16} aria-hidden="true" />
                  Tailor my CV
                </Link>
                <a
                  href={job.applyUrl}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => trackEvent("cv_match_clicked", { action: "apply" })}
                  className="dashboard-secondary-btn dashboard-secondary-btn-sm tap-target"
                >
                  Apply
                  <ArrowSquareOutIcon size={16} aria-hidden="true" />
                </a>
              </>
            )}
            <button
              type="button"
              onClick={() => onSave(job.applyUrl)}
              disabled={saved || saving}
              className={cn(
                "dashboard-secondary-btn dashboard-secondary-btn-sm tap-target",
                saved && "text-[var(--dash-success)]"
              )}
            >
              {saved ? (
                <CheckCircleIcon size={16} weight="fill" aria-hidden="true" />
              ) : (
                <BookmarkSimpleIcon size={16} aria-hidden="true" />
              )}
              {saved ? "Saved" : "Save"}
            </button>
          </>
        )}
      </div>
    </li>
  );
}

// Jobs from the pool ranked against the uploaded CV, with the skills that
// matched and the ones that did not. Fit and chips come from
// /api/matches/cv, so nothing here is made up.
export function CvMatchesCard({ className, delay = 0.15 }) {
  const [savedUrls, setSavedUrls] = useState(() => new Set());
  const queryClient = useQueryClient();
  const { data, isError, isLoading } = useQuery({
    queryKey: ["cv-matches", MATCH_COUNT],
    queryFn: fetchCvMatches,
  });

  const save = useMutation({
    mutationFn: async (url) => {
      const res = await fetch("/api/saved-jobs/pool", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn't save this job.");
      return url;
    },
    onSuccess: (url) => {
      setSavedUrls((prev) => new Set(prev).add(url));
      queryClient.invalidateQueries({ queryKey: ["saved-jobs"] });
      toast.success("Saved to your jobs");
    },
    onError: (error) => toast.error(error.message),
  });

  const jobs = data?.data ?? [];

  let body;
  if (isError) {
    body = (
      <p className="mt-4 border-t border-line pt-4 text-app-body text-ink-2">
        Couldn&apos;t load your matches. Refresh the page.
      </p>
    );
  } else if (data?.needsCv) {
    body = (
      <div className="mt-4 flex flex-col items-start gap-4 border-t border-line pt-4">
        <div>
          <p className="text-app-label font-medium text-ink-0">Upload your CV first</p>
          <p className="mt-1 text-app-body leading-6 text-ink-2">
            We rank every job against the CV on your account, so the list needs one.
          </p>
        </div>
        <Link
          href="/dashboard/resume"
          className="dashboard-secondary-btn dashboard-secondary-btn-sm tap-target"
        >
          Upload my CV
        </Link>
      </div>
    );
  } else if (data && jobs.length === 0) {
    body = (
      <div className="mt-4 border-t border-line pt-4">
        <p className="text-app-label font-medium text-ink-0">No matches yet</p>
        <p className="mt-1 text-app-body leading-6 text-ink-2">
          New roles arrive twice a day. Check back soon.
        </p>
      </div>
    );
  } else if (jobs.length > 0) {
    body = (
      <ul className="mt-4 flex flex-col divide-y divide-line border-t border-line pt-4">
        {jobs.map((job) => (
          <MatchRow
            key={job.id}
            job={job}
            saved={savedUrls.has(job.applyUrl)}
            saving={save.isPending && save.variables === job.applyUrl}
            onSave={save.mutate}
          />
        ))}
      </ul>
    );
  } else if (isLoading) {
    body = (
      <div className="mt-4 flex flex-col gap-2 border-t border-line pt-4" aria-busy="true">
        <div className="tool-skeleton h-4 w-2/3 rounded-sm" />
        <div className="tool-skeleton h-3 w-1/2 rounded-sm" />
      </div>
    );
  }

  return (
    <DashboardPanel delay={delay} className={className}>
      <DashboardPanelHeader
        title="Jobs we found for you"
        description="Ranked against the roles and skills in your CV."
        href="/dashboard/resume"
        linkLabel="My CV"
      />
      {body}
      {jobs.length > 0 && (
        <p className="mt-4 border-t border-line pt-4 text-app-caption text-ink-3">
          Want to browse everything?{" "}
          <Link href="/dashboard/jobs?tab=all" className="font-medium text-ink-1 underline underline-offset-2">
            See all jobs
          </Link>
        </p>
      )}
    </DashboardPanel>
  );
}
