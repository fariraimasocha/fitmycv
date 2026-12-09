# FitMyCV design pattern

The landing page (`app/[locale]/page.js`) is the reference. Every public page
and every new screen should look like it belongs next to it. This file names
the pieces that page is built from so you can reuse them, not reinvent them.

Everything below already exists in `app/globals.css` or `components/`. If you
need something that is not here, build it from these tokens and add it here.

## The feel in one paragraph

Warm paper, not white. Dark ink, not black. One terracotta accent, used
sparingly. Big editorial serif headlines over a friendly grotesque body.
Generous space, hairline borders, soft layered shadows. Motion is quick and
settles fast. Nothing glows, nothing gradients, nothing shouts.

## 1. Tokens

Always use the `--landing-*` variables, never a raw hex. They switch between
the light and dark theme on `.landing-root`, and the dashboard remaps them to
its own `--dash-*` palette, so one class works in all three places.

| Role | Token | Use for |
|---|---|---|
| Page ground | `--landing-bg` / `--landing-paper` | Page background |
| Soft ground | `--landing-paper-soft` | Alternate bands, chips, hover fills |
| Strong ground | `--landing-paper-strong` | Tinted bands, preview frames |
| Surface | `--landing-surface` | Cards, inputs, popovers |
| Ink | `--landing-ink` | Headings, primary text |
| Soft ink | `--landing-ink-soft` | Body copy, descriptions |
| Faint ink | `--landing-ink-faint` | Meta: counts, domains, timestamps |
| Line | `--landing-line` | Every border and divider |
| Primary | `--landing-primary` + `--landing-on-primary` | Primary buttons, active states |
| Primary soft | `--landing-primary-soft` | Icon tiles, selected tabs |
| Accent | `--landing-accent` (`-dark`, `-soft`, `-line`) | The one highlight: italic headline words, eyebrows, step numbers, errors |
| Success | `--landing-success` / `-soft` | Confirmations only |

Rules:
- **Text on a primary fill uses `--landing-on-primary`**, never `white`. Primary is cream in the dark theme.
- **Accent is a spice.** One accented thing per view: a headline word, an eyebrow, or a step number. Not all three.
- **Shades keep the hue.** A darker or lighter step moves OKLCH lightness or mixes toward the token's own pair (`color-mix(in oklch, var(--landing-primary) 84%, var(--landing-on-primary))`). Never mix toward grey.

## 2. Type

Three faces, each with one job.

| Face | Variable | Job |
|---|---|---|
| Instrument Serif 400 | `--font-serif` | Display only: hero and section titles |
| Bricolage Grotesque | `--font-outfit` (remapped on `.landing-root`) | UI headings, card titles, buttons |
| Bricolage Grotesque | `--font-sans` | Body copy |

Scale, from the landing page:

| Role | Class | Size |
|---|---|---|
| Hero title | `.public-hero-title` / `.public-product-title` | `clamp(40px, 5vw, 72px)`, serif, `-0.025em` |
| Section title | `.public-section-title` | `clamp(32px, 3.5vw, 50px)`, serif |
| Hero lede | `.public-hero-description` | 18px, line-height 1.7, soft ink, max 620px |
| Section body | `.public-copy` | 17px, line-height 1.8, max 60ch |
| Card title | `font-outfit text-base font-extrabold` | 16px |
| Body in cards | `text-sm leading-6` soft ink | 14px |
| Eyebrow | `.landing-eyebrow-plain` or `.public-eyebrow` | 12 to 13px, 600, uppercase, `0.12em` |
| Meta | `text-xs` faint ink | 12px |

Rules:
- **Compact heroes** (`MarketingPage` with `compactHero`, used on tool and directory pages) set the title in the grotesque at 36 to 48px, so the page's own content leads.
- **Serif is for display, never for UI.** No serif on buttons, labels, cards or forms.
- **Italic serif `<em>` in a headline turns accent.** That is the signature move. Use it on one or two words, not a whole line.
- **Hierarchy comes from weight and colour before size.** Ink for what matters, soft ink for support, faint ink for meta.
- `text-wrap: balance` on headings, `pretty` on paragraphs.

## 3. Space and layout

- **Container:** `.public-container` (1240px) for the header and landing sections, `.landing-container` (1180px) for content pages.
- **Section rhythm:** `.public-section` (64 to 112px) on the landing page, `.landing-section` (48 to 80px) for content pages, `.landing-section-tight` for follow-on bands.
- **Bands alternate grounds** (`bg`, `.landing-muted-band`, `.landing-tinted-band`) so no two neighbouring sections share a background. The ground change is the divider. Do not add a border on top of it.
- **More space around a group than inside it.** Card padding 20 to 24px (`p-5`/`p-6`), grid gap 16px (`gap-4`), section heading to grid 16px, between groups 48px (`gap-12`).
- **Directories and lists:** 240px sticky sidebar for filters (`lg:grid-cols-[15rem_1fr]`, `lg:sticky lg:top-24`), content on the right. The header is sticky and 80px tall, so anything sticky or anchored needs `top-24` / `scroll-mt-24`.
- **Story rows:** `.public-story` / `.public-story-reverse` for copy beside a product frame, 0.8 to 1.2 split.
- Use Tailwind v4 scale values (`p-5`, `gap-6`, `min-h-75`), not brackets.

## 4. Surfaces and depth

| Piece | Class | Notes |
|---|---|---|
| Card | `.landing-card` + `rounded-2xl` | Hairline border, two-layer soft shadow that deepens on hover |
| Card that lifts | add `.landing-lift` | Rises on hover, motion dropped under reduced motion |
| Emphasised card | `.landing-card-strong` | Uses `--landing-shadow-sm` |
| Product frame | `.product-preview-frame` | Strong ground, 10px padding, 18px radius, fake browser bar |
| Icon tile | `.landing-icon` | Primary-soft fill with an inset hairline |
| Logo tile | `SiteLogo` | Favicon on a tinted tile, initial as fallback |

Rules:
- **One level of elevation per view.** Cards sit on the ground. Do not nest a shadowed card inside a shadowed card; use a hairline or a soft fill inside.
- **Radius:** 2xl (16px) for cards, xl (12px) for inputs and compact cards, lg/md for small controls, full for pills.
- **Whole card is the link** when it goes one place. Secondary links inside sit above it with `relative z-10`.

## 5. Components

| Need | Use |
|---|---|
| Main action | `.landing-primary-btn` (add `group` and an `ArrowRightIcon` that nudges `translate-x-0.5` on hover) |
| Second action | `.landing-secondary-btn` |
| Small action | `-sm` variants |
| Action on a dark band | `.landing-pill-btn` + `.landing-pill-solid` / `.landing-pill-ghost` |
| Text link | `.public-text-link` (underlined, offset 5px, accent on hover) |
| Section label | `.landing-eyebrow-plain`; `.landing-eyebrow` only with a leading dot or icon |
| Toggle | `.landing-switch` |
| Tabs | `.product-preview-tabs` pattern: pill buttons, selected on primary-soft |
| Hero input | `JobLinkForm` from `components/landing/Hero.js` |
| Closing CTA | `CTABand` |
| FAQ | `FaqSection` / `FounderFaqSection` |
| Content page shell | `MarketingPage` (hero, prose, FAQ, related rail, CTA band, schema) |
| Full-page loading | `<Loader />` from `@/components/Loader` |
| Icons | Phosphor with the `Icon` suffix, 16 to 18px in buttons, `aria-hidden` |

One primary button per view. Everything else is secondary, a pill or a link.

## 6. Motion

- **Easing:** `--ease-out-quart` in CSS, `ENTER` from `lib/motion.js` in JS. Starts fast, settles.
- **Durations:** `--dur-fast` 200ms (press, colour), `--dur` 250ms (default), `--dur-slow` 400ms (card shadow, lift).
- **Hero entrance:** `.landing-rise` with `-1` to `-4` stagger. CSS, so it runs before hydration.
- **Scroll reveal:** `.landing-reveal`, scroll-driven CSS with no JS. Browsers without support simply show the content.
- **Press:** `scale(0.98)` on buttons, `0.97` on pills.
- **Always** respect `prefers-reduced-motion` (CSS) or `useReducedMotion()` (motion/react). Drop movement, keep colour and shadow changes.
- **Never** animate inside the CV or cover letter document, and do not fade on every keystroke.

## 7. Page recipes

**Landing or product page:** header, serif hero with one accented italic word,
lede, one primary action, product frame, alternating bands (stats, how it
works, stories, proof, pricing, FAQ), `CTABand`, footer.

**Content or SEO page:** `MarketingPage` with a page object in
`content/pages/`. Use `compactHero: true` when the page's own content (a tool
or a directory) should be on the first screen.

**Directory page:** compact hero, sticky filter sidebar, grouped card grid with
a heading, a hairline rule and a count per group, an honest empty state.

## 8. Copy and honesty

The rules in `CLAUDE.md` apply: no dashes as punctuation, plain words, second
person, and every claim backed by the data. Counts on screen are computed, not
typed. Empty and error states say what happened and what to do next.

## Before you ship a screen

- [ ] Only `--landing-*` tokens, no raw hex
- [ ] Serif only on display headings, at most one accented italic phrase
- [ ] One primary button in view
- [ ] Neighbouring sections use different grounds, no extra borders
- [ ] Cards use `.landing-card`, no nested shadows
- [ ] Works in the light and dark theme, and at 390px
- [ ] Reduced motion respected
- [ ] Copy passes `npm run check:copy`
