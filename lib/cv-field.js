import { parseCvDate } from "./ats/rules.js";

// Filling in one missing detail from the tailor result: a contact field or a
// date. Pure, so the page and the route agree on what is allowed.

const BASICS = /^basics\.(name|email|phone|location)$/;
const DATE = /^(work|education)\.(\d{1,2})\.(startDate|endDate)$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Whether a finding at this path can be fixed with one input. */
export const isOneField = (path) => BASICS.test(path) || DATE.test(path);
export const isDateField = (path) => DATE.test(path);

/** "2024-03" written the way the entry's other date is, so one CV keeps one style. */
export function matchDateStyle(value, other) {
  const m = /^(\d{4})-(\d{2})$/.exec(value);
  if (!m) return value;
  const shape = parseCvDate(other)?.shape;
  if (shape === "slash") return `${m[2]}/${m[1]}`;
  // English month names only. Another language keeps the plain number form.
  if (shape === "name" && MONTHS.some((name) => String(other).includes(name))) return `${MONTHS[m[2] - 1]} ${m[1]}`;
  return value;
}

/** Returns { code, error } or { path, value, section, index, field }. */
export function readField(cv, body) {
  const path = typeof body?.path === "string" ? body.path : "";
  const value = typeof body?.value === "string" ? body.value.replace(/\s+/g, " ").trim() : "";
  if (!value || value.length > 200) return { code: "empty", error: "Fill in this field first." };

  const basics = BASICS.exec(path);
  if (basics) {
    if (basics[1] === "email" && !EMAIL.test(value)) return { code: "email", error: "Enter an email like name@example.com." };
    return { path, value, section: "basics", field: basics[1] };
  }

  const date = DATE.exec(path);
  const entry = date && cv?.[date[1]]?.[Number(date[2])];
  if (!entry) return { code: "path", error: "This detail can't be changed here." };
  const field = date[3];
  const parsed = parseCvDate(value);
  if (!parsed || (parsed.present && field === "startDate")) return { code: "date", error: "Use a date like 2022-03." };
  const other = parseCvDate(field === "endDate" ? entry.startDate : entry.endDate);
  if (other && !other.present && !parsed.present) {
    const [start, end] = field === "endDate" ? [other, parsed] : [parsed, other];
    if (end.hi < start.lo) return { code: "order", error: "The end date is before the start date." };
  }
  return {
    path,
    section: date[1],
    index: Number(date[2]),
    field,
    value: matchDateStyle(value, field === "endDate" ? entry.startDate : entry.endDate),
  };
}

/** A new CV with the field set. */
export function setField(cv, { section, index, field, value }) {
  if (section === "basics") return { ...cv, basics: { ...cv.basics, [field]: value } };
  return { ...cv, [section]: cv[section].map((entry, i) => (i === index ? { ...entry, [field]: value } : entry)) };
}

const SAME = { work: ["company", "position"], education: ["institution", "degree"] };
const key = (value) => String(value ?? "").trim().toLowerCase();

/**
 * The same field on My CV, or null when it can't be told apart. The entry must
 * agree on the old value too, so a date the user changed there is never lost.
 */
export function sameFieldOn(reference, cv, change) {
  const { section, index, field } = change;
  if (section === "basics") return key(reference?.basics?.[field]) === key(cv.basics?.[field]) ? change : null;
  const entry = cv[section][index];
  const names = [...SAME[section], "startDate", "endDate"];
  const matches = (reference?.[section] || []).flatMap((other, i) =>
    names.every((name) => key(other?.[name]) === key(entry[name])) ? [i] : [],
  );
  return matches.length === 1 ? { ...change, index: matches[0] } : null;
}
