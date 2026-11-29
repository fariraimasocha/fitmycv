"use client";

import { useEffect, useState } from "react";
import { msUntilBirthdayEnds, countdownParts } from "@/lib/birthday-sale";

// null on the server and first paint, so markup matches. Then ticks each second.
export function useBirthdayCountdown() {
  const [ms, setMs] = useState(null);
  useEffect(() => {
    const tick = () => setMs(msUntilBirthdayEnds());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  return ms === null ? null : countdownParts(ms);
}

const pad = (n) => String(n).padStart(2, "0");

export function formatCountdown({ hours, minutes, seconds }) {
  return `${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;
}
