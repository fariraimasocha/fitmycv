"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import { toast } from "sonner";
import { useLocale, useTranslations } from "next-intl";
import {
  CrownIcon,
  ArrowSquareOutIcon,
  CheckCircleIcon,
  TrashIcon,
  WarningCircleIcon,
  GoogleLogoIcon,
} from "@phosphor-icons/react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import Loader from "@/components/Loader";
import {
  DashboardPageShell,
  DashboardPageHeader,
  DashboardPanel,
} from "@/components/dashboard";
import { cn } from "@/lib/utils";
import { dateLocale } from "@/i18n/routing";

// Subscription statuses with a translated label. Anything else shows as stored.
const KNOWN_STATUSES = ["active", "canceled", "trialing", "past_due", "incomplete", "unpaid"];

function formatDate(dateStr, locale) {
  if (!dateStr) return null;
  return new Date(dateStr).toLocaleDateString(dateLocale(locale), {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

// Small pill, not a headline. The plan name is already in the card's copy.
function PlanBadge({ isPremium, status }) {
  const t = useTranslations("dashboard.profile");
  if (!isPremium) {
    return (
      <span className="inline-flex h-6 shrink-0 items-center rounded-full bg-surface-2 px-2.5 text-xs font-medium text-muted-foreground">
        {t("planFree")}
      </span>
    );
  }
  if (status === "canceled") {
    return (
      <span className="inline-flex h-6 shrink-0 items-center rounded-full bg-[var(--landing-accent-soft)] px-2.5 text-xs font-medium text-[var(--landing-accent-dark)]">
        {t("planCancelling")}
      </span>
    );
  }
  return (
    <span className="inline-flex h-6 shrink-0 items-center rounded-full bg-[var(--landing-success-soft)] px-2.5 text-xs font-medium text-[var(--landing-success)]">
      {t("planPro")}
    </span>
  );
}

// Labels come from messages (profile.features.<key>).
const PRO_FEATURES = ["tailoredPdf", "coverLetterPdf", "dailyMatches"];

export default function ProfilePage() {
  const t = useTranslations("dashboard.profile");
  const locale = useLocale();
  const { data: session, status, update } = useSession();
  const router = useRouter();
  const hasRefreshed = useRef(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [deleting, setDeleting] = useState(false);

  // Refresh JWT from DB once, avoids stale isPremium after Polar webhook
  useEffect(() => {
    if (hasRefreshed.current || status !== "authenticated") return;
    hasRefreshed.current = true;
    void update({});
  }, [status, update]);

  // Surface billing redirect errors, then clean the query string
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("error") === "portal_failed") {
      toast.error(t("portalError"));
      router.replace("/dashboard/profile", { scroll: false });
    }
  }, [router, t]);

  if (status === "loading" && !session) return <Loader />;

  const user = session?.user ?? {};
  const initials = user.name
    ? user.name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
    : "U";

  const isPremium = !!user.isPremium;
  const subscriptionStatus = user.subscriptionStatus ?? null;
  const periodEnd = user.subscriptionCurrentPeriodEnd
    ? formatDate(user.subscriptionCurrentPeriodEnd, locale)
    : null;

  const statusLabel = !subscriptionStatus
    ? t("statuses.active")
    : KNOWN_STATUSES.includes(subscriptionStatus)
      ? t(`statuses.${subscriptionStatus}`)
      : subscriptionStatus;
  const statusDot =
    subscriptionStatus === "canceled"
      ? "bg-[var(--landing-accent)]"
      : ["past_due", "unpaid", "incomplete"].includes(subscriptionStatus)
        ? "bg-destructive"
        : "bg-[var(--landing-success)]";

  const deletedItems = [
    t("deletedItems.profile"),
    t("deletedItems.cvs"),
    t("deletedItems.applications"),
    t("deletedItems.subscription"),
  ];

  const isDeleteConfirmed =
    deleteConfirm.trim().toLowerCase() ===
    String(user.email ?? "")
      .trim()
      .toLowerCase();

  const handleDeleteAccount = async () => {
    if (!isDeleteConfirmed || deleting) return;
    setDeleting(true);
    try {
      const res = await fetch("/api/user/delete", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmation: deleteConfirm.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || t("deleteError"));
      toast.success(t("deleted"));
      setDeleteOpen(false);
      setDeleteConfirm("");
      // Clear any cached onboarding flag
      try {
        sessionStorage.removeItem("onboardingJustCompleted");
      } catch {}
      await signOut({ redirectTo: "/" });
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t("deleteError")
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <DashboardPageShell>
      <DashboardPageHeader title={t("title")} description={t("description")} />

      <div className="grid items-start gap-4 lg:grid-cols-5">
        {/* The plan is the only thing here with actions, so it gets the room. */}
        <DashboardPanel className="lg:col-span-3" delay={0.05}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2>
                <span className="text-base font-semibold text-foreground">{t("plan")}</span>
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {isPremium ? t("planDescriptionPro") : t("planDescriptionFree")}
              </p>
            </div>
            <PlanBadge isPremium={isPremium} status={subscriptionStatus} />
          </div>

          {isPremium && (
            <div className="mt-5 rounded-control bg-surface-2 px-4 py-3">
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <span className={cn("size-1.5 rounded-full", statusDot)} aria-hidden="true" />
                  {t("status")}
                </span>
                <span className="font-medium text-foreground">{statusLabel}</span>
              </div>
              {periodEnd && (
                <div className="mt-2 flex items-center justify-between gap-3 text-sm">
                  <span className="text-muted-foreground">
                    {subscriptionStatus === "canceled" ? t("accessUntil") : t("renewsOn")}
                  </span>
                  <span className="font-medium tabular-nums text-foreground">{periodEnd}</span>
                </div>
              )}
            </div>
          )}

          <p className="mt-5 text-xs font-medium text-ink-3">
            {isPremium ? t("includedInPlan") : t("includedInPro")}
          </p>
          <ul className="mt-1 flex flex-col divide-y divide-line">
            {PRO_FEATURES.map((feature) => (
              <li key={feature} className="flex items-center gap-2.5 py-3 text-sm">
                <CheckCircleIcon
                  size={16}
                  weight={isPremium ? "fill" : "regular"}
                  className={cn(
                    "shrink-0",
                    isPremium ? "text-[var(--landing-success)]" : "text-ink-3",
                  )}
                  aria-hidden="true"
                />
                <span className={isPremium ? "text-ink-1" : "text-ink-3"}>
                  {t(`features.${feature}`)}
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-5 flex">
            {isPremium ? (
              <Link href="/api/polar/portal" className="dashboard-secondary-btn w-full sm:w-auto">
                <ArrowSquareOutIcon size={16} aria-hidden="true" />
                {t("manageBilling")}
              </Link>
            ) : (
              <Link href="/dashboard/upgrade" className="dashboard-primary-btn w-full sm:w-auto">
                <CrownIcon size={16} aria-hidden="true" />
                {t("upgrade")}
              </Link>
            )}
          </div>
        </DashboardPanel>

        <DashboardPanel className="lg:col-span-2" delay={0.1}>
          <div className="flex items-center gap-4">
            <Avatar className="size-14 ring-1 ring-line">
              <AvatarImage src={user.image} alt="" />
              <AvatarFallback className="bg-surface-2 font-outfit text-lg font-semibold text-foreground">
                {initials}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <p className="truncate font-outfit text-lg font-semibold text-foreground">
                {user.name ?? t("notSet")}
              </p>
              <p className="mt-0.5 truncate text-sm text-muted-foreground">
                {user.email ?? t("notSet")}
              </p>
            </div>
          </div>
          <div className="mt-5 flex flex-col gap-2 border-t border-line pt-4">
            <p className="text-xs font-medium text-ink-3">{t("account")}</p>
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <GoogleLogoIcon size={15} aria-hidden="true" />
              {t("signedInWithGoogle")}
            </p>
          </div>
        </DashboardPanel>
      </div>

      {/* Not one more card. A quiet, separated edge of the page for the one
          action that cannot be undone. */}
      <section className="rounded-plate border border-destructive/20 px-4 py-5 sm:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="max-w-xl">
            <h2 className="flex items-center gap-2">
              <WarningCircleIcon
                size={16}
                weight="fill"
                aria-hidden="true"
                className="text-destructive"
              />
              <span className="text-sm font-semibold text-destructive">{t("deleteAccount")}</span>
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">{t("deleteDescription")}</p>
            <p className="mt-3 text-xs leading-5 text-muted-foreground">
              {t("whatGetsDeleted")}: {deletedItems.join(", ")}.
            </p>
            {isPremium && (
              <p className="mt-2 text-xs font-medium text-destructive">{t("activePlanWarning")}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setDeleteConfirm("");
              setDeleteOpen(true);
            }}
            className="dashboard-secondary-btn w-full text-destructive hover:border-destructive/40 hover:bg-destructive/10 sm:w-auto sm:shrink-0"
          >
            <TrashIcon size={16} aria-hidden="true" />
            {t("deleteAccount")}
          </button>
        </div>
      </section>

      <Dialog
        open={deleteOpen}
        onOpenChange={(open) => {
          setDeleteOpen(open);
          if (!open) setDeleteConfirm("");
        }}
      >
        <DialogContent className="rounded-plate border-line bg-card sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <TrashIcon size={20} aria-hidden="true" />
              {t("dialogTitle")}
            </DialogTitle>
            <DialogDescription className="text-start">
              {t.rich("dialogDescription", {
                email: user.email ?? "",
                strong: (chunks) => <span className="font-medium text-foreground">{chunks}</span>,
              })}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="rounded-control border border-destructive/20 bg-destructive/5 p-3">
              <p className="text-sm font-medium text-destructive">{t("cannotUndo")}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {t("dialogWarning")}
                {isPremium ? ` ${t("dialogWarningPro")}` : ""}
              </p>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="delete-confirm" className="text-sm font-medium">
                {t.rich("typeToConfirm", {
                  email: user.email ?? "",
                  strong: (chunks) => <span className="font-semibold">{chunks}</span>,
                })}
              </Label>
              <Input
                id="delete-confirm"
                placeholder={user.email ?? t("emailPlaceholder")}
                value={deleteConfirm}
                onChange={(e) => setDeleteConfirm(e.target.value)}
                autoComplete="off"
                className="h-control border-input"
                disabled={deleting}
              />
            </div>
          </div>

          <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={() => {
                setDeleteOpen(false);
                setDeleteConfirm("");
              }}
              disabled={deleting}
              className="dashboard-secondary-btn w-full sm:w-auto"
            >
              {t("cancel")}
            </button>
            <Button
              variant="destructive"
              onClick={handleDeleteAccount}
              disabled={!isDeleteConfirmed || deleting}
              className="h-control w-full rounded-control px-4 font-outfit text-sm font-medium sm:w-auto"
            >
              {deleting ? t("deleting") : t("deleteAccount")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardPageShell>
  );
}
