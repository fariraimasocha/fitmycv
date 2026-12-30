"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import {
  PencilSimpleIcon,
  XIcon,
  FloppyDiskIcon,
  SpinnerGapIcon,
  WarningIcon,
} from "@phosphor-icons/react";
import { Textarea } from "@/components/ui/textarea";
import { DashboardPanelHeader } from "@/components/dashboard";
import { letterEvidence, unbackedClaims } from "@/lib/letter-audit";

export default function CoverLetterCard({
  content,
  editable,
  onSave,
  isSaving,
  fontStack,
  cv,
  jobTitle,
}) {
  const [isEditing, setIsEditing] = useState(false);
  const t = useTranslations("tailor.coverLetter");
  const [editedContent, setEditedContent] = useState(content);
  // Read from the letter as it stands, so both lists follow the user's edits.
  const evidence = useMemo(() => (cv && content ? letterEvidence(content, cv) : []), [content, cv]);
  const claims = useMemo(() => (cv && content ? unbackedClaims(content, cv, jobTitle) : []), [content, cv, jobTitle]);

  const handleSave = () => {
    onSave?.(editedContent);
    setIsEditing(false);
  };

  const handleCancel = () => {
    setEditedContent(content);
    setIsEditing(false);
  };

  return (
    <section className="dashboard-card flex flex-col overflow-hidden rounded-lg">
      <div className="dashboard-card-pad border-b border-[var(--landing-line)]">
        <DashboardPanelHeader
          className="sm:items-center"
          title={t("title")}
          description={content ? t("descriptionWritten") : t("descriptionEmpty")}
          action={
            editable ? (
              <button
                type="button"
                className="dashboard-secondary-btn dashboard-secondary-btn-sm shrink-0"
                aria-label={isEditing ? t("cancelAria") : t("editAria")}
                onClick={() => (isEditing ? handleCancel() : setIsEditing(true))}
              >
                {isEditing ? (
                  <>
                    <XIcon size={14} aria-hidden="true" />
                    {t("cancel")}
                  </>
                ) : (
                  <>
                    <PencilSimpleIcon size={14} aria-hidden="true" />
                    {t("edit")}
                  </>
                )}
              </button>
            ) : undefined
          }
        />
      </div>
      <div className="dashboard-card-pad">
        {editable && isEditing ? (
          <div className="flex flex-col gap-4">
            <Textarea
              value={editedContent}
              onChange={(e) => setEditedContent(e.target.value)}
              rows={16}
              aria-label={t("textAria")}
              className="text-sm leading-relaxed"
            />
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving}
                aria-busy={isSaving}
                className="dashboard-primary-btn"
              >
                {isSaving ? (
                  <>
                    <SpinnerGapIcon size={16} className="animate-spin" aria-hidden="true" />
                    {t("saving")}
                  </>
                ) : (
                  <>
                    <FloppyDiskIcon size={16} aria-hidden="true" />
                    {t("save")}
                  </>
                )}
              </button>
            </div>
          </div>
        ) : content ? (
          <>
          {/* Shown as the page it becomes, in the CV's font, so what you read
              here is what the PDF looks like. */}
          <article
            className="mx-auto max-w-2xl rounded-md border border-[var(--landing-line)] bg-white px-4 py-8 text-base leading-7 text-foreground sm:px-8 sm:py-8"
            style={fontStack ? { fontFamily: fontStack } : undefined}
          >
            {content
              .split(/\n\s*\n/)
              .filter((paragraph) => paragraph.trim())
              .map((paragraph, i) => (
                <p key={`${i}-${paragraph.slice(0, 24)}`} className="mb-4 whitespace-pre-line break-words last:mb-0">
                  {paragraph.trim()}
                </p>
              ))}
          </article>
          {(claims.length > 0 || evidence.length > 0) && (
            <div className="mx-auto mt-6 flex max-w-2xl flex-col gap-6">
              {claims.length > 0 && (
                <section aria-labelledby="letter-claims-title" className="rounded-md border border-[var(--landing-accent-line)] bg-[var(--landing-accent-soft)] p-4">
                  <h3 id="letter-claims-title" className="flex items-center gap-2 text-sm font-semibold text-[var(--landing-ink)]">
                    <WarningIcon size={16} aria-hidden="true" />
                    {t("claimsTitle")}
                  </h3>
                  <p className="mt-1 text-sm leading-6 text-[var(--landing-ink-soft)]">{t("claimsNote")}</p>
                  <ul className="mt-3 flex flex-col gap-3">
                    {claims.map((claim) => (
                      <li key={claim.sentence} className="text-sm leading-6">
                        <p className="break-words text-[var(--landing-ink)]">{claim.sentence}</p>
                        <p className="text-[var(--landing-ink-soft)]">{t("claimTerms", { terms: claim.terms.join(", ") })}</p>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {evidence.length > 0 && (
                <section aria-labelledby="letter-evidence-title">
                  <h3 id="letter-evidence-title" className="text-sm font-semibold text-[var(--landing-ink)]">
                    {t("evidenceTitle")}
                  </h3>
                  <p className="mt-1 text-sm leading-6 text-[var(--landing-ink-soft)]">{t("evidenceNote")}</p>
                  <ul className="mt-3 flex flex-col gap-3">
                    {evidence.map((item) => (
                      <li key={item.line} className="border-l-2 border-[var(--landing-line)] pl-3 text-sm leading-6">
                        {item.role && <p className="text-[var(--landing-ink-soft)]">{item.role}</p>}
                        <p className="break-words text-[var(--landing-ink)]">{item.line}</p>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}
          </>
        ) : (
          <div className="flex flex-col items-start gap-4 rounded-md border border-dashed border-[var(--landing-line)] bg-[var(--landing-paper-soft)] p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm leading-6 text-[var(--landing-ink-soft)]">
              {t("empty")}
              {editable ? ` ${t("emptyEditable")}` : ""}
            </p>
            {editable && (
              <button
                type="button"
                className="dashboard-secondary-btn dashboard-secondary-btn-sm shrink-0"
                onClick={() => setIsEditing(true)}
              >
                <PencilSimpleIcon size={14} aria-hidden="true" />
                {t("writeOwn")}
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
