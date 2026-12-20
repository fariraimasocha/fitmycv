import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import {
  ArrowRightIcon,
  CheckCircleIcon,
  EnvelopeSimpleIcon,
  LightningIcon,
  MagnifyingGlassIcon,
  PaperPlaneTiltIcon,
  PenNibIcon,
} from "@phosphor-icons/react/dist/ssr";

const POINTS = ["matched", "prepared", "replies"];

const ROWS = [
  { key: "matched", icon: MagnifyingGlassIcon },
  { key: "prepared", icon: PenNibIcon },
  { key: "applied", icon: PaperPlaneTiltIcon },
  { key: "inbox", icon: EnvelopeSimpleIcon },
];

function AutopilotDemo() {
  const t = useTranslations("landing.autopilot");
  return (
    <div
      aria-hidden="true"
      className="rounded-[24px] border border-[var(--landing-line)] bg-[var(--landing-surface)] p-5 sm:p-7"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-full bg-[var(--landing-accent-soft)] text-[var(--landing-accent)]">
            <LightningIcon size={18} weight="fill" />
          </span>
          <span className="font-outfit text-base font-semibold text-[var(--landing-ink)]">
            {t("demo.title")}
          </span>
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--landing-accent-line)] bg-[var(--landing-accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--landing-accent)]">
          <span className="size-1.5 rounded-full bg-[var(--landing-accent)]" />
          {t("demo.on")}
        </span>
      </div>

      <ol className="mt-6 flex flex-col">
        {ROWS.map(({ key, icon: Icon }, index) => (
          <li key={key} className="relative flex gap-3.5 pb-6 last:pb-0">
            {index < ROWS.length - 1 && (
              <span
                aria-hidden="true"
                className="absolute start-[15px] top-8 bottom-1 w-px bg-[var(--landing-line)]"
              />
            )}
            <span className="relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full border border-[var(--landing-line)] bg-[var(--landing-surface)] text-[var(--landing-ink-soft)]">
              <Icon size={15} />
            </span>
            <span className="min-w-0 flex-1 pt-0.5">
              <span className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-medium text-[var(--landing-ink)]">
                  {t(`demo.rows.${key}.title`)}
                </span>
                <span className="shrink-0 rounded-full border border-[var(--landing-line)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--landing-ink-faint)]">
                  {t(`demo.rows.${key}.tag`)}
                </span>
              </span>
              <span className="mt-0.5 block truncate text-[13px] text-[var(--landing-ink-soft)]">
                {t(`demo.rows.${key}.meta`)}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export default function AutopilotSection() {
  const t = useTranslations("landing.autopilot");
  return (
    <section id="autopilot" className="public-section">
      <div className="public-container">
        <div className="public-story">
          <div className="public-story-copy">
            <p className="public-eyebrow">{t("eyebrow")}</p>
            <h2 className="public-section-title">{t("title")}</h2>
            <p className="public-copy">{t("body")}</p>
            <ul className="mt-6 flex flex-col gap-3">
              {POINTS.map((key) => (
                <li key={key} className="flex items-start gap-3">
                  <CheckCircleIcon
                    size={18}
                    weight="fill"
                    aria-hidden="true"
                    className="mt-0.5 shrink-0 text-[var(--landing-accent)]"
                  />
                  <span className="text-[15px] leading-6 text-[var(--landing-ink-soft)]">
                    {t(`points.${key}`)}
                  </span>
                </li>
              ))}
            </ul>
            <Link href="/#pricing" className="public-text-link">
              {t("cta")}
              <ArrowRightIcon size={18} aria-hidden="true" className="rtl:-scale-x-100" />
            </Link>
            <p className="mt-4 max-w-[46ch] text-[13px] leading-5 text-[var(--landing-ink-faint)]">
              {t("note")}
            </p>
          </div>
          <AutopilotDemo />
        </div>
      </div>
    </section>
  );
}
