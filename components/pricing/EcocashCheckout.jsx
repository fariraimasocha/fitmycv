"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { useTranslations } from "next-intl";
import { CheckCircleIcon, DeviceMobileIcon, SpinnerGapIcon } from "@phosphor-icons/react";
import { useRouter as useLocaleRouter } from "@/i18n/navigation";
import { useCheckoutStore } from "@/stores/checkout-store";
import { normalizeEcocashPhone } from "@/lib/ecocash-phone";
import { requestJson } from "@/lib/request-json";
import { trackEvent } from "@/lib/analytics";
import Wave from "@/components/Wave";

const SLOW_AFTER_MS = 2 * 60 * 1000;

const BUTTONS = {
  landing: ["landing-primary-btn", "landing-secondary-btn"],
  dashboard: ["dashboard-primary-btn", "dashboard-secondary-btn"],
};

// Pay with EcoCash through Pesepay, for Zimbabwe visitors only. The buyer
// types their number, approves the PIN prompt on their phone, and this polls
// until Pesepay says paid or failed.
// options: [{ plan: "lifetime" | "single", price: "16.99", label }]
export default function EcocashCheckout({ options, cvId = null, variant = "landing", source }) {
  const t = useTranslations("pages.pricingCards.ecocash");
  const { data: session } = useSession();
  const localeRouter = useLocaleRouter();
  const setPendingCheckout = useCheckoutStore((s) => s.setPendingCheckout);
  const [phone, setPhone] = useState("");
  const [payment, setPayment] = useState(null); // { id, plan, price }
  const [slowId, setSlowId] = useState(null);
  const [phoneInvalid, setPhoneInvalid] = useState(false);
  const phoneInput = useRef(null);
  const errorId = useId();
  // Set by the redirect in proxy.js when the buyer tapped Pay, then signed in.
  // They still owe us a number, so the field takes the cursor.
  const [fromSignIn] = useState(
    () => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("pay") === "ecocash",
  );
  const phoneIcon = useRef(null);
  const slow = Boolean(payment?.id) && slowId === payment.id;

  const start = useMutation({
    mutationFn: ({ plan }) =>
      requestJson("/api/pesepay/ecocash", { method: "POST", body: { plan, phone, cvId } }),
    onSuccess: (data, option) => setPayment({ id: data.paymentId, plan: option.plan, price: option.price }),
  });

  const status = useQuery({
    queryKey: ["ecocash-payment", payment?.id],
    queryFn: () => requestJson(`/api/pesepay/ecocash/${payment.id}`),
    enabled: Boolean(payment?.id),
    refetchInterval: (query) => (query.state.data?.status === "pending" || !query.state.data ? 3000 : false),
    refetchIntervalInBackground: true,
  });
  const state = status.data?.status;

  // Past two minutes, offer a way out instead of a spinner with no end.
  useEffect(() => {
    const id = payment?.id;
    if (!id) return;
    const timer = setTimeout(() => setSlowId(id), SLOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, [payment?.id]);

  // Same endings as Polar: the success page waits for Pro, a single CV opens.
  const nextUrl =
    payment?.plan === "single" && cvId
      ? `/dashboard/tailored/${cvId}?unlock=pending`
      : `/payment/success?plan=${payment?.plan}`;

  // The wave's onFinish moves on once "Paid" has landed. This timer is the
  // backstop in case it never reports (it runs about 4s).
  useEffect(() => {
    if (state !== "paid" || !payment) return;
    trackEvent("ecocash_paid", { plan: payment.plan, source });
    const timer = setTimeout(() => window.location.assign(nextUrl), 6000);
    return () => clearTimeout(timer);
  }, [state, payment, source, nextUrl]);

  const reset = () => {
    setPayment(null);
    setPhoneInvalid(false);
    start.reset();
  };

  const pay = (option) => {
    if (start.isPending) return;
    // Checked here, not by the browser. Its own popup is easy to miss on a
    // phone and left no trace when a buyer tapped Pay with no number.
    if (session?.user && !normalizeEcocashPhone(phone)) {
      trackEvent("ecocash_phone_invalid", { source, empty: !phone.trim() });
      start.reset();
      setPhoneInvalid(true);
      phoneInput.current?.focus();
      return;
    }
    trackEvent("checkout_start", { tier: "africa", plan: option.plan, source, provider: "ecocash" });
    if (!session?.user) {
      setPendingCheckout(true, "ecocash");
      localeRouter.push("/auth");
      return;
    }
    start.mutate(option);
  };

  // Waiting on the phone, then paid. The money moment gets the one wave in
  // this flow: a green ring opens from the phone icon into "Paid".
  if (payment && state !== "failed") {
    return (
      <Wave
        revealed={state === "paid"}
        type="center"
        source={phoneIcon}
        palette="green"
        onFinish={(paid) => paid && window.location.assign(nextUrl)}
        className="rounded-xl"
        revealedContent={
          <div role="status" className="flex h-full flex-col items-center justify-center gap-2 rounded-xl bg-[var(--landing-surface)] p-4 text-center">
            <CheckCircleIcon size={32} weight="fill" className="text-[var(--landing-success)]" aria-hidden="true" />
            <p className="font-outfit text-base font-semibold text-[var(--landing-ink)]">{t("paidTitle")}</p>
            <p className="text-sm text-[var(--landing-ink-soft)]">
              {t(payment.plan === "single" ? "paidSingle" : "paidLifetime")}
            </p>
          </div>
        }
      >
        <div role="status" aria-live="polite" className="flex flex-col gap-3 rounded-xl border border-[var(--landing-line)] bg-[var(--landing-surface)] p-4">
          <div className="flex items-start gap-3">
            <span ref={phoneIcon} className="mt-0.5 shrink-0">
              <DeviceMobileIcon size={24} className="text-[var(--landing-accent)]" aria-hidden="true" />
            </span>
            <div className="flex flex-col gap-1">
              <p className="font-outfit text-sm font-semibold text-[var(--landing-ink)]">{t("waitingTitle")}</p>
              <p className="text-sm text-[var(--landing-ink-soft)]">
                {t("waitingBody", { phone, price: payment.price })}
              </p>
            </div>
          </div>
          {slow ? (
            <div className="flex flex-col gap-2">
              <p className="text-sm text-[var(--landing-ink-soft)]">{t("slow")}</p>
              <div className="flex gap-2">
                <button type="button" onClick={() => status.refetch()} className={`${BUTTONS[variant][1]} flex-1 rounded-xl text-sm`}>
                  {t("checkAgain")}
                </button>
                <button type="button" onClick={reset} className={`${BUTTONS[variant][1]} flex-1 rounded-xl text-sm`}>
                  {t("tryAgain")}
                </button>
              </div>
            </div>
          ) : (
            <p className="flex items-center gap-2 text-xs text-[var(--landing-ink-soft)]">
              <SpinnerGapIcon size={14} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
              {t("checking")}
            </p>
          )}
        </div>
      </Wave>
    );
  }

  const error = phoneInvalid ? t("phoneInvalid") : state === "failed" ? t("failed") : start.error?.message;

  return (
    <form
      noValidate
      className="flex w-full flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        pay(options[0]);
      }}
    >
      {session?.user ? (
        <label className="flex flex-col gap-1.5 text-left">
          <span className="text-sm font-semibold text-[var(--landing-ink)]">{t("phoneLabel")}</span>
          <input
            ref={phoneInput}
            autoFocus={fromSignIn}
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            placeholder="077 123 4567"
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              if (error) reset();
            }}
            required
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            className="h-11 w-full rounded-xl border border-[var(--landing-line)] bg-[var(--landing-surface)] px-3 text-base text-[var(--landing-ink)] tabular-nums outline-none focus:border-[var(--landing-accent)] focus:ring-2 focus:ring-[var(--landing-accent)]/25"
          />
        </label>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="text-left text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      ) : null}
      {options.map((option, i) => (
        <button
          key={option.plan}
          type={i === 0 ? "submit" : "button"}
          onClick={i === 0 ? undefined : () => pay(option)}
          disabled={start.isPending}
          aria-busy={start.isPending && start.variables?.plan === option.plan}
          className={`${BUTTONS[variant][i === 0 ? 0 : 1]} w-full cursor-pointer rounded-xl font-outfit text-sm disabled:cursor-wait disabled:opacity-60`}
        >
          {option.label}
        </button>
      ))}
      <p className="text-center text-xs text-[var(--landing-ink-soft)]">{t(session?.user ? "note" : "noteSignedOut")}</p>
    </form>
  );
}
