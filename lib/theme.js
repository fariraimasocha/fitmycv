"use client";

import { useEffect, useState } from "react";
import { flushSync } from "react-dom";

const KEY = "fitmycv-theme";
const EVENT = "fitmycv:theme";

/** Runs in <head> before paint so the chosen theme never flashes. */
export const THEME_BOOT = `try{var t=localStorage.getItem('${KEY}');if(t!=='light')document.documentElement.classList.add('dark')}catch(e){}`;

const current = () => (document.documentElement.classList.contains("dark") ? "dark" : "light");

function apply(theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
  document.documentElement.style.colorScheme = theme === "dark" ? "dark" : "light";
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", theme === "dark" ? "#1f1f1f" : "#f7f4ef");
  window.dispatchEvent(new Event(EVENT));
}

let transition;
let cleanup;

/** `from` is the click point: the new theme grows out of it as a circle. */
export function setTheme(theme, from) {
  try {
    localStorage.setItem(KEY, theme);
  } catch {}
  if (theme === current()) return;
  transition?.skipTransition();
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    apply(theme);
    return;
  }
  if (typeof document.startViewTransition === "function") {
    transition = document.startViewTransition(() => flushSync(() => apply(theme)));
    void transition.finished.catch(() => {});
    const { x, y } = from ?? { x: innerWidth / 2, y: 0 };
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    transition.ready
      .then(() =>
        document.documentElement.animate(
          { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
          { duration: 480, easing: "cubic-bezier(.4,0,.2,1)", pseudoElement: "::view-transition-new(root)" },
        ),
      )
      .catch(() => {});
  } else {
    clearTimeout(cleanup);
    document.documentElement.classList.add("theme-switching");
    void document.documentElement.offsetWidth;
    apply(theme);
    cleanup = setTimeout(() => document.documentElement.classList.remove("theme-switching"), 220);
  }
}

export function useTheme() {
  const [theme, set] = useState("dark");
  useEffect(() => {
    const sync = () => set(current());
    sync();
    window.addEventListener(EVENT, sync);
    return () => window.removeEventListener(EVENT, sync);
  }, []);
  return theme;
}