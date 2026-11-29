"use client";

import CopyCodeButton from "@/components/birthday/CopyCodeButton";
import { useBirthdayCountdown, formatCountdown } from "@/components/birthday/useBirthdayCountdown";
import { BIRTHDAY_PERCENT } from "@/lib/birthday-sale";

// Lifetime card line: the code, the price after it, and the time left.
export default function BirthdayDeal({ price }) {
  const countdown = useBirthdayCountdown();
  if (!countdown || countdown.ended) return null;
  const n = Number(price);
  const after = Number.isFinite(n) ? (Math.round(n * (100 - BIRTHDAY_PERCENT)) / 100).toFixed(2) : null;

  return (
    <div className="flex flex-col gap-1 rounded-xl border border-[var(--landing-accent)] bg-[var(--landing-accent-soft)] px-4 py-3 text-sm text-[var(--landing-ink)]">
      <p className="flex flex-wrap items-center gap-x-1.5">
        <span className="font-semibold">Birthday deal: {BIRTHDAY_PERCENT}% off with code</span>
        <CopyCodeButton source="pricing_card" className="text-[var(--landing-accent)]" />
      </p>
      {after ? (
        <p className="text-[var(--landing-ink-soft)]">
          Pay <span className="font-semibold tabular-nums text-[var(--landing-ink)]">${after}</span> once you enter the code at checkout.
        </p>
      ) : null}
      <p className="font-outfit font-semibold tabular-nums text-[var(--landing-ink-soft)]" aria-live="off">
        Ends in {formatCountdown(countdown)}
      </p>
    </div>
  );
}
