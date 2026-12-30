// Ghost job checker for /ghost-job-checker: reads a job posting's text for
// signs that it is closed, old or a standing "talent pool" ad.
//
// ponytail: regexes over the posting text, plus one look at the employer's own
// board when the link is on Greenhouse, Lever or Ashby (lib/job-board-check.js).
// No model call. It can say what the posting and the board show, never whether
// a company is really hiring, and the page copy says so. Add a signal when a
// real posting slips past.
import { sentenceWith } from "./interviewer-questions.js";

const BOARD_NAMES = { greenhouse: "Greenhouse", lever: "Lever", ashby: "Ashby" };

const DAY_MS = 86_400_000;
const UNIT_DAYS = { hour: 0, day: 1, week: 7, month: 30 };

const CLOSED =
  /no longer accepting applications|(job|posting|position|vacancy) (has )?(expired|closed)|position (has been )?filled|job is no longer available/i;
const EVERGREEN =
  /talent (pool|community|network)|future (opportunities|openings|vacancies|roles)|always (accepting|hiring|looking)|evergreen|pipeline of (candidates|talent)|general application|speculative application/i;
const PAY = /[$£€]\s?\d|\bsalary\b|\bcompensation\b|\bpay (range|band)\b|\bper (hour|year|annum)\b|\bOTE\b/i;
const AGE = /\b(re)?posted\s+(\d+)\+?\s+(hour|day|week|month)s?\s+ago/i;
const DEADLINE = /(closing date|apply by|application deadline|applications close|deadline)\s*(?:is|:|-)?\s*([^\n.]{4,40})/i;
const APPLICANTS = /(over|more than)?\s*(\d[\d,]*)\+?\s+applicants/i;

/** Days since the posting says it went up, or null when it does not say. */
export function postingAgeDays(text) {
  const match = text.match(AGE);
  if (!match) return null;
  return Number(match[2]) * UNIT_DAYS[match[3].toLowerCase()];
}

/** The closing date the posting names, or null when none parses. */
export function postingDeadline(text) {
  const match = text.match(DEADLINE);
  if (!match) return null;
  const raw = match[2].replace(/(\d)(st|nd|rd|th)\b/g, "$1").trim();
  const time = Date.parse(raw);
  return Number.isNaN(time) ? null : { time, raw: match[2].trim() };
}

/**
 * Signals, each with a level: "red" means stop and check, "amber" means worth a
 * look, "green" means the posting shows it is live. `now` is passed in so the
 * check stays pure. `board` is the reply from checkBoard, when there is one.
 *
 * One weak sign is not enough to warn. A closed notice, a passed closing date
 * or a job gone from the employer's board settles it alone. Anything else needs
 * a second sign before the verdict turns red.
 */
export function checkGhostJob(text, now, board = null) {
  const signals = [];
  const add = (id, level, title, detail, source = null) =>
    signals.push({ id, level, title, detail, source });

  if (CLOSED.test(text)) {
    add("closed", "red", "The posting says it is closed", "Applications sent now will most likely go nowhere.", sentenceWith(text, CLOSED));
  }

  const listed = board?.status === "listed";
  const boardName = BOARD_NAMES[board?.source] ?? "";
  if (board?.status === "gone") {
    add("gone", "red", "No longer on the employer's job board", `${boardName} lists this employer's open jobs, and this one is not there any more.`);
  } else if (board?.status === "unlisted") {
    add("unlisted", "amber", "Not on the employer's public job list", `The employer's public ${boardName} list does not show this job. It may be closed, or shared by link only.`);
  } else if (listed) {
    add("listed", "green", "Still on the employer's job board", `We found this job on the employer's public ${boardName} list just now.`);
  }

  // The posting's own words first. The board's first published date fills in
  // when the posting does not say.
  const published = Date.parse(board?.firstPublished ?? "");
  const age = postingAgeDays(text) ?? (listed && published <= now ? Math.floor((now - published) / DAY_MS) : null);
  if (age !== null && age >= 30 && listed) {
    add("age", "amber", `Posted about ${age} days ago`, "It is still on the employer's board, but it has been open a long time. Ask the recruiter where the search stands.", sentenceWith(text, AGE));
  } else if (age !== null && age >= 30) {
    add("age", "red", `Posted about ${age} days ago`, "Check that it is still listed on the company's own careers page before you spend time on it.", sentenceWith(text, AGE));
  } else if (age !== null && age >= 14) {
    add("age", "amber", `Posted about ${age} days ago`, "Still worth applying, but do it this week.", sentenceWith(text, AGE));
  } else if (age !== null) {
    add("age", "green", age ? `Posted ${age} ${age === 1 ? "day" : "days"} ago` : "Posted today", "A fresh posting. Apply while it is new.", sentenceWith(text, AGE));
  }

  if (/\breposted\b/i.test(text)) {
    add("reposted", "amber", "The posting was reposted", "Reposting can mean the first round found no one, or that the ad runs all the time.", sentenceWith(text, /\breposted\b/i));
  }

  const deadline = postingDeadline(text);
  if (deadline && deadline.time < now - DAY_MS) {
    add("deadline", "red", "The closing date has passed", `The posting says it closed on ${deadline.raw}.`, sentenceWith(text, DEADLINE));
  } else if (deadline) {
    add("deadline", "green", `Open until ${deadline.raw}`, "The posting names a closing date that has not passed.", sentenceWith(text, DEADLINE));
  }

  if (EVERGREEN.test(text)) {
    add("evergreen", "red", "It reads like a talent pool ad", "Words like talent pool or future opportunities can mean there is no open seat today. Ask the recruiter before you spend time on it.", sentenceWith(text, EVERGREEN));
  }

  const applicants = text.match(APPLICANTS);
  if (applicants && Number(applicants[2].replace(/,/g, "")) >= 200) {
    add("applicants", "amber", applicants[0].trim(), "A crowded posting. Make sure your CV uses the posting's own wording.", sentenceWith(text, APPLICANTS));
  }

  if (!PAY.test(text)) {
    add("pay", "amber", "No pay range", "Several US states and some countries now require a pay range in job ads. A missing one is worth asking about.");
  }

  const words = text.split(/\s+/).filter(Boolean).length;
  if (words < 150) {
    add("thin", "amber", "Very little detail", `The posting is only ${words} words long, with little about the duties. Ask what the job involves before you apply.`);
  }

  const reds = signals.filter((s) => s.level === "red").length;
  const ambers = signals.filter((s) => s.level === "amber").length;
  const closed = signals.some((s) => s.id === "closed" || s.id === "gone" || (s.id === "deadline" && s.level === "red"));
  const verdict =
    closed || (reds && reds + ambers >= 2)
      ? { level: "red", label: "Check before you apply" }
      : reds || ambers >= 2
        ? { level: "amber", label: "Some warning signs" }
        : { level: "green", label: "Looks like a live posting" };

  return { verdict, signals, closed };
}
