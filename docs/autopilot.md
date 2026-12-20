# Autopilot

Autopilot prepares matched jobs for you and keeps your applications up to date from your Gmail inbox.

## What it does

- **Prepare.** Once a day, for each user with Autopilot on, the cron picks matched jobs above their minimum score and tailors a CV and cover letter. The application is added to Applications as Saved.
- **Email (opt-in).** If the job posting lists an application email and the mode is `email`, Autopilot sends the application from the user's Gmail with the tailored CV attached as a PDF, then marks the application as Applied with a follow-up date.
- **Track.** Application emails from ATS senders (Greenhouse, Lever, Workday, Ashby, and others) are classified as confirmation, screening, interview, offer or rejection. The matching application moves forward in the pipeline. Unclear emails wait under "Inbox updates" for the user to link or ignore.

## Limits

- Premium only.
- Daily cap per user (1 to 10, default 3), minimum match score (default 60), excluded companies.
- One shared job budget per run (10 jobs). Each user gets up to their daily cap inside it, and users rotate by last run.
- Never applies to the same posting twice (a unique key per user and normalized URL).
- No form submission on job boards. LinkedIn and Indeed prohibit automation, and Workday-style forms need a browser. Those jobs stay in the prepared queue.

## Finding an application email

The email channel is only used when an address is trustworthy.

1. The posting is scraped with Exa, asking for highlights around the apply instructions. Highlighted lines are read before the full text, so an address next to "send your CV to" outranks a footer address.
2. Addresses are ranked by their local part (jobs@ and careers@ first, then recruiting@, then hr@, then personal addresses) and by apply words around them. Generic inboxes such as support@ or hello@ stay as hints but are never emailed automatically.
3. If the posting has no address and the mode is email, one Exa search looks for the company's careers or contact pages and one contents call reads the best three. A page must name the company to be trusted, so a search hit for an unrelated company is discarded.
4. Only addresses that read as an application channel (jobs@, careers@, or hr@ next to an apply instruction) are sent automatically. Everything else stays in the prepared queue for the user to send.

## Google Cloud setup

The Gmail link reuses the app's existing Google OAuth client, with a second provider named `google-gmail`. Do not create a new client.

1. Enable the Gmail API (APIs & Services → Library → Gmail API).
2. Google Auth Platform → Data Access (older console: OAuth consent screen → Scopes). Add:
   - `https://www.googleapis.com/auth/gmail.send` (sensitive)
   - `https://www.googleapis.com/auth/gmail.readonly` (restricted)
3. Google Auth Platform → Clients, edit the existing `fitmycv` web client. Under Authorized redirect URIs add:
   - `http://localhost:3000/api/auth/callback/google-gmail`
   - `https://www.fitmycv.link/api/auth/callback/google-gmail`
   - `https://fitmycv.link/api/auth/callback/google-gmail`
4. Google Auth Platform → Audience. While the app is unverified, add test users (up to 100) and use it with them.
5. For public use, submit for OAuth verification. `gmail.readonly` is a restricted scope and also needs the annual CASA security assessment.

If Google shows `redirect_uri_mismatch`, the URI in the error message is the one missing from step 3. Add it exactly, port included, then wait a few minutes.

No new environment variables are needed: the flow uses `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. The cron needs `CRON_SECRET` as before.

## Data

- Tokens live in the Auth.js `accounts` collection, provider `google-gmail`. `lib/gmail.js` is the only code that reads or refreshes them.
- `InboxEvent` stores sender, subject, snippet, classification and the linked application. Full email bodies are never stored.
- `AutopilotEvent` is the audit log for prepared, emailed, skipped and failed jobs.
- Disconnecting Gmail revokes the token, deletes the account row and the stored `InboxEvent` records, and the mode falls back to `prepare`.

## Files

- `lib/gmail.js`, `lib/gmail-mime.js`: Gmail API access and MIME building.
- `lib/inbox-sync.js`: reads and classifies inbox mail, updates applications.
- `lib/autopilot.js`: candidate selection, tailoring, sending.
- `lib/cv-pdf.js`: the attached CV PDF.
- `lib/autopilot-rules.js`: pure helpers, tested by `pnpm check:autopilot`.
- `app/api/autopilot/*`: settings, Gmail status, activity, inbox review, manual run.
- `app/api/cron/autopilot`: the hourly sweep, called by `cron-worker`.
- `components/autopilot/*`, `app/(app)/dashboard/autopilot`.

## Known limitations

- The CV PDF uses the standard PDF fonts, which only cover Latin characters. Text in other scripts is dropped from the attachment. The cover letter in the email body is not affected.
- Inbox tracking only reads mail from known ATS sender domains. A rejection sent from a company's own domain is missed and can be linked by hand.

## Deploying

- `AutopilotEvent` and `InboxEvent` rely on unique indexes (`{userId, dedupeKey}` and `{userId, gmailMessageId}`). On Workers, Mongoose does not build indexes at runtime, so run the app once from node against the database (as with the other models) before relying on the dedupe.
- The daily sweep is `0 9 * * *` in `cron-worker/wrangler.toml`. Redeploy the cron worker after changing it.

