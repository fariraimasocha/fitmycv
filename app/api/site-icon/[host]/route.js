import { REMOTE_JOB_BOARDS } from "@/content/remote-job-boards";
import { REMOTE_COMPANIES } from "@/content/remote-companies";

// Favicons for the remote directories, served from our origin so the browser
// and the CDN can keep them. Each site's own /favicon.ico often comes with
// no-cache, which reloads ~300 icons on every visit.
//
// Only hosts from the two lists are fetched, so this is not an open proxy.
const hostOf = (url) => {
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
};

const ALLOWED = new Set(
  [...REMOTE_JOB_BOARDS.map((b) => b.url), ...REMOTE_COMPANIES.map((c) => c.careersUrl)]
    .map(hostOf)
    .filter(Boolean)
);

const MAX_BYTES = 256 * 1024;
const ONE_MONTH = 60 * 60 * 24 * 30;

// A missing icon is cached for a day so the fallback initial does not refetch on every visit.
const missing = () =>
  new Response(null, { status: 404, headers: { "Cache-Control": "public, max-age=86400, s-maxage=86400" } });

const HEADERS = { "User-Agent": "Mozilla/5.0 (compatible; FitMyCV/1.0; +https://www.fitmycv.com)" };

async function fetchIcon(url) {
  const res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(5000), headers: HEADERS });
  const type = res.headers.get("content-type") || "";
  if (!res.ok || !type.startsWith("image/")) return null;
  const body = await res.arrayBuffer();
  if (!body.byteLength || body.byteLength > MAX_BYTES) return null;
  return { body, type };
}

// Many sites have no /favicon.ico and name their icon in the page head instead.
// ponytail: regex over the head, not an HTML parser; misses icons injected by JS.
async function iconFromHomepage(host) {
  const res = await fetch(`https://${host}/`, { redirect: "follow", signal: AbortSignal.timeout(5000), headers: HEADERS });
  if (!res.ok) return null;
  const html = (await res.text()).slice(0, 200_000);
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    if (!/\brel=["'][^"']*\bicon\b/i.test(tag)) continue;
    const href = /\bhref=["']([^"']+)["']/i.exec(tag)?.[1];
    if (!href) continue;
    const url = new URL(href.replace(/&amp;/g, "&"), res.url);
    if (url.protocol !== "https:") continue;
    const icon = await fetchIcon(url.href).catch(() => null);
    if (icon) return icon;
  }
  return null;
}

export async function GET(_request, { params }) {
  const { host } = await params;
  if (!ALLOWED.has(host)) return new Response(null, { status: 404 });

  try {
    const icon =
      (await fetchIcon(`https://${host}/favicon.ico`).catch(() => null)) ?? (await iconFromHomepage(host));
    if (!icon) return missing();

    return new Response(icon.body, {
      headers: {
        "Content-Type": icon.type,
        "Cache-Control": `public, max-age=${ONE_MONTH}, s-maxage=${ONE_MONTH}, stale-while-revalidate=${ONE_MONTH}`,
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'",
      },
    });
  } catch {
    return missing();
  }
}
