# FitMyCV

## Project Overview

FitMyCV lets users upload a reference CV, paste a job listing URL, and receive a tailored CV and cover letter optimized for that specific role. The app scrapes job requirements, matches them against the user's experience, and generates customized application documents.

## Tech Stack

- **Framework:** Next.js 16, React 19, Tailwind CSS v4
- **Tailwind CSS:** use Tailwind v4 native utility values (e.g. `min-h-75`, `p-4`, `gap-6`) instead of arbitrary bracket syntax (e.g. `min-h-[300px]`, `p-[16px]`, `gap-[24px]`). Tailwind v4's spacing scale is `1 unit = 4px` (so `75 = 300px`).
- **Auth:** NextAuth (Google OAuth)
- **DB/ORM:** mongoose/MongoDB
- **APIs:** Exa.ai (job page scraping), Groq for every model call (`chat()` and `MODEL_SMART` / `MODEL_FAST` from `lib/groq.js`)
- **PDF:** unpdf (extract text), TBD (generate downloadable PDFs)
- **Icons:** use @phosphor-icons/react. Always use the `Icon` suffix (e.g. `HouseIcon`, `XIcon`, `ListIcon`). Bare names like `X`, `List` are deprecated.
- **Data fetching, caching and Mutations:** use tanstack-query
- **Toasts:** use sonner (`import { toast } from "sonner"`) for all notifications
- **State Management:** use zustand for global state management
- **Loading:** use `<Loader />` from `@/components/Loader`. This is the default full-page loader for all pages.

## User Flow

1. Sign in (Google OAuth via NextAuth)
2. Upload reference CV (PDF). Text extracted via unpdf, parsed via Groq into structured JSON
3. Paste a job link. Exa.ai scrapes the page, Groq extracts key requirements
4. Generate tailored CV. OpenAI rewrites CV to match job requirements
5. Generate cover letter. OpenAI creates a cover letter from the tailored CV plus job context
6. Download tailored CV and cover letter as PDFs
7. View history of all generated CVs

## Key Models

- **ReferenceCV**: user's uploaded base CV (structured JSON)
- **JobPosting**: scraped job requirements
- **TailoredCV**: generated CV matched to a specific job
- **CoverLetter**: generated cover letter for a specific job

## Implementation Phases

1. Models: ReferenceCV, JobPosting, TailoredCV, CoverLetter
2. Reference CV upload: API route, server actions, My CV page
3. Job scraping: Exa.ai util, API route, JobLinkInput component
4. CV tailoring: OpenAI util, API route, TailoredCVView component
5. Cover letter: API route, CoverLetterView component
6. Dashboard layout: Sidebar, all pages wired up
7. PDF export: pdf-generator util, download API route
8. History page: list all generated CVs with download links

## Smoke Tests

1. Upload a PDF CV, then verify it parses and saves to ReferenceCV model
2. Visit My CV page, then verify stored CV displays correctly
3. Re-upload CV, then verify it updates (not duplicates)
4. Paste a LinkedIn job URL, then verify Exa.ai scrapes requirements correctly
5. Generate tailored CV, then verify content is adjusted for the job
6. Generate cover letter, then verify it references the job and user's experience
7. Download PDF, then verify CV and cover letter render as proper PDFs

## Writing Copy

Copy means any text a user reads: page headings, body text, button labels, empty
states, error messages, toasts, tooltips, alt text, and metadata.

- **For voice-led copy (testimonials, founder notes, landing headlines, bios),
  invoke the `writer` skill.** Use the user's approved language, and never
  invent quotes or facts about real people.
- **Before writing or editing copy, invoke the `ux-writing` skill.** It lives in
  `.agents/skills/ux-writing` and covers buttons, errors, empty states, forms,
  and tone. Do not write copy from instinct when the skill is right there.
- **Never use dashes as punctuation in copy.** No em dash, no en dash, no double
  hyphen standing in for one. Use a full stop, a comma, a colon, or split the
  sentence. Hyphens inside a compound word ("full-stack", "opt-in") are fine.
- **Every claim must be verifiable from the data.** Do not write "no expired
  listings" unless something actually filters expired listings. If a claim
  cannot be backed, cut it.
- **Say the thing plainly.** Short sentences, ordinary words, active voice, and
  second person. No marketing puffery.

This applies to code comments and commit messages too, minus the skill step.

## Building Features

- **Invoke the `ponytail` skill before building.** Take the smallest change
  that works: reuse what the repo already has (`lib/ats-detect.js`, the
  `components/tools` pattern, existing score endpoints) before writing new
  code, and add no dependency for what a few lines can do.

## Designing UX

- **Follow `DESIGN.md`.** It is the design pattern taken from the landing page:
  tokens, type, spacing, surfaces, components, motion and page recipes. Reuse
  its classes before writing new styles, and run its checklist before shipping.

The skills live in `.claude/skills/`. Invoke the matching skill before you design or review a flow, a screen state or an interaction.

- **`peak-end-moments`:** for core flows, success screens, completion
  states, onboarding and wait screens. Pick one peak, design the ending, and
  fix the low points.
- **`behavior-design`:** for AI wait states, first-run screens, primary
  actions, dashboards, and progress or streak UI. Covers feedback loops,
  Hick's law, Fitts's law, social proof and open loops.
- **`emotional-design`:** for confirmation moments, small wins, polish in
  high-stakes flows, first impressions, and tactile charts and cards.
- **`ceiling-breaker`:** for screens that look fine but feel generic, and
  for limit, error, empty and offline states. Also use it for cross-page
  consistency and for honest progress or retention mechanics.

All four follow the copy rules above. Celebrate only what the data shows,
never invent activity numbers, use no dark patterns, respect
`useReducedMotion()`, and never add motion inside the CV document itself.

## React Hooks Rules

- **Always include all referenced variables in dependency arrays.** Every variable used inside `useEffect`, `useMemo`, or `useCallback` must appear in its dependency array. Missing deps cause stale closure bugs and lint errors.
- **Never call impure functions during render.** Functions like `Date.now()`, random value generation, or `new Date()` must not be called directly in the render body or inside `useMemo`/`useCallback`. Capture values that should run once in a `useState` lazy initializer (`useState(() => Date.now())`), then reference the state value in hooks. Use Web Crypto APIs for security-sensitive randomness.

# CLAUDE.md

Instructions for AI coding agents working with this codebase.

<!-- opensrc:start -->

## Source Code Reference

Source code for dependencies is available in `opensrc/` for deeper understanding of implementation details.

See `opensrc/sources.json` for the list of available packages and their versions.

Use this source code when you need to understand how a package works internally, not just its types/interface.

### Fetching Additional Source Code

To fetch source code for a package or repository you need to understand, run:

```bash
npx opensrc <package>           # npm package (e.g., npx opensrc zod)
npx opensrc pypi:<package>      # Python package (e.g., npx opensrc pypi:requests)
npx opensrc crates:<package>    # Rust crate (e.g., npx opensrc crates:serde)
npx opensrc <owner>/<repo>      # GitHub repo (e.g., npx opensrc vercel/ai)
```

<!-- opensrc:end -->
