"use client";

import { MoonIcon, SunIcon } from "@phosphor-icons/react";
import { useTranslations } from "next-intl";
import { setTheme, useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

const iconBtnBase =
  "inline-flex items-center justify-center text-muted-foreground transition hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--landing-accent)]";

const dashboardBtnBase =
  "inline-flex shrink-0 items-center justify-center rounded-control border border-line bg-surface-2 text-ink-1 transition duration-200 ease-out hover:border-line-strong hover:bg-surface-3 hover:text-ink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dash-accent/40 active:scale-[0.97]";

export default function ThemeToggle({ labeled = false, size = "md", chrome = "marketing", className = "" }) {
  const t = useTranslations("header");
  const theme = useTheme();
  const next = theme === "dark" ? "light" : "dark";
  const isDashboard = chrome === "dashboard";
  const iconSize = size === "sm" ? 18 : 20;
  const buttonSize = size === "sm" ? "size-8" : "size-9";

  const shellClass = isDashboard
    ? cn(dashboardBtnBase, buttonSize, className)
    : cn(iconBtnBase, buttonSize, "rounded-lg", className);

  return (
    <button
      type="button"
      aria-label={t(next === "dark" ? "darkMode" : "lightMode")}
      title={t(next === "dark" ? "darkMode" : "lightMode")}
      onClick={(e) => {
        const b = e.currentTarget.getBoundingClientRect();
        setTheme(next, { x: b.left + b.width / 2, y: b.top + b.height / 2 });
      }}
      className={
        labeled
          ? cn(
              "flex min-h-11 w-full items-center gap-3 rounded-xl px-3 hover:bg-muted",
              className
            )
          : shellClass
      }
    >
      {theme === "dark" ? (
        <SunIcon size={iconSize} aria-hidden />
      ) : (
        <MoonIcon size={iconSize} aria-hidden />
      )}
      {labeled && t(next === "dark" ? "darkMode" : "lightMode")}
    </button>
  );
}