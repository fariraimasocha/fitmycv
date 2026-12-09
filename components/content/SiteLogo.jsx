"use client";

import { useState } from "react";

// Soft tiles for the initial-letter fallback, all from the landing tokens so
// they follow the theme. Picked by name, so a site keeps the same tint.
const TINTS = [
  "bg-[var(--landing-primary-soft)] text-[var(--landing-primary-dark)]",
  "bg-[var(--landing-accent-soft)] text-[var(--landing-accent-dark)]",
  "bg-[var(--landing-surface)] text-[var(--landing-ink)]",
];

const tintFor = (name) =>
  TINTS[[...String(name)].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % TINTS.length];

function hostOf(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}

// A site's own favicon, or its initial when the site has none.
//
// The icon comes straight from the site's origin, not a third-party icon
// service, so looking at this page does not hand the list of boards to someone
// else. referrerPolicy keeps the request clean for sites that block hotlinks.
// The initial is the fallback for a missing icon, a dead site or a response
// that is not an image, which browsers report as an img error.
export default function SiteLogo({ url, name, compact = false }) {
  const [failed, setFailed] = useState(false);
  const host = hostOf(url);
  const tile = compact ? "size-5 rounded-md" : "size-10 rounded-lg";

  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center overflow-hidden border border-[var(--landing-line)] ${tile} ${tintFor(name)}`}
    >
      {host && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`https://${host}/favicon.ico`}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          // An icon that failed before hydration never fires onError, so check on mount.
          ref={(img) => {
            if (img?.complete && !img.naturalWidth) setFailed(true);
          }}
          className={compact ? "size-3.5 object-contain" : "size-6 object-contain"}
        />
      ) : (
        <span
          className={`font-outfit font-extrabold uppercase ${compact ? "text-[9px]" : "text-sm"}`}
        >
          {String(name).trim()[0] ?? "?"}
        </span>
      )}
    </span>
  );
}
