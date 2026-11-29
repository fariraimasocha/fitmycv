"use client";

import { useSession } from "next-auth/react";
import { Link } from "@/i18n/navigation";
import CopyCodeButton from "@/components/birthday/CopyCodeButton";
import { useBirthdayCountdown, formatCountdown } from "@/components/birthday/useBirthdayCountdown";
import { trackEvent } from "@/lib/analytics";
import { BIRTHDAY_PERCENT } from "@/lib/birthday-sale";

// Top banner only, no popup. Hidden for Pro users and once the sale ends.
export default function BirthdayPromo({ children }) {
  const { data: session } = useSession();
  const countdown = useBirthdayCountdown();
  const show = countdown && !countdown.ended && !session?.user?.isPremium;

  return (
    <>
      {show ? (
        // Renders above .landing-root, so opt into .landing-dark for the cream primary.
        <div className="landing-dark bg-[var(--landing-primary)] text-center text-[var(--landing-on-primary)]">
          <p className="inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-1 px-3 py-2 text-sm leading-snug">
            <span>It&apos;s my birthday, so FitMyCV Lifetime is {BIRTHDAY_PERCENT}% off. Code</span>
            <CopyCodeButton source="banner" className="text-[var(--landing-on-primary)] decoration-[var(--landing-on-primary)]/40" />
            <span className="hidden opacity-30 sm:inline" aria-hidden="true">·</span>
            <span className="font-outfit text-xs font-semibold tabular-nums sm:text-sm">
              <span className="font-medium opacity-70">Ends in </span>
              {formatCountdown(countdown)}
            </span>
            <span className="hidden opacity-30 sm:inline" aria-hidden="true">·</span>
            <Link
              href="/pricing"
              onClick={() => trackEvent("birthday_banner_click")}
              className="font-semibold text-[var(--landing-accent)] underline underline-offset-2 hover:text-[var(--landing-accent-dark)]"
            >
              Get the deal →
            </Link>
          </p>
        </div>
      ) : null}
      {children}
    </>
  );
}
