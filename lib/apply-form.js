// Reads the application form behind a job link, for the hiring systems that
// publish it, and turns every question into one shape:
//
//   { id, label, type, required, options, demographic }
//
// type is text, textarea, select, multi, boolean, file, date or number. The
// readers are pure so scripts/check-apply-form.mjs can test them on samples.
import { countryFrom, parseAtsUrl } from "./job-crawler.js";
import { textFromHtml } from "./job-extract.js";

const MAX_FIELDS = 80;
const MAX_OPTIONS = 300;

const clean = (value, max = 600) => textFromHtml(String(value ?? "")).replace(/\s+/g, " ").trim().slice(0, max);

function field({ id, label, type, required, options = [], demographic = false }) {
  return {
    id: String(id),
    label: clean(label),
    type,
    required: Boolean(required),
    options: options
      .map((option) => ({ label: clean(option.label, 300), value: String(option.value ?? option.label) }))
      .filter((option) => option.label)
      .slice(0, MAX_OPTIONS),
    ...(demographic ? { demographic: true } : {}),
  };
}

const GREENHOUSE_TYPES = {
  input_text: "text",
  textarea: "textarea",
  input_file: "file",
  multi_value_single_select: "select",
  multi_value_multi_select: "multi",
};

export function greenhouseFields(job) {
  const read = (question, demographic) => {
    // A CV question offers a file or pasted text. The first one is the upload.
    const input = question.fields?.[0];
    const type = GREENHOUSE_TYPES[input?.type];
    if (!type) return null;
    return field({
      id: input.name,
      label: question.label,
      type,
      required: question.required,
      options: input.values ?? [],
      demographic,
    });
  };
  return [
    ...(job?.questions ?? []).map((q) => read(q, false)),
    ...(job?.location_questions ?? []).map((q) => read(q, false)),
    ...(job?.compliance ?? []).flatMap((group) => (group.questions ?? []).map((q) => read(q, true))),
    ...(job?.demographic_questions?.questions ?? []).map((q) =>
      field({
        id: `demographic_${q.id}`,
        label: q.label,
        type: q.type === "multi_value_multi_select" ? "multi" : "select",
        required: q.required,
        options: (q.answer_options ?? []).map((o) => ({ label: o.label, value: o.id })),
        demographic: true,
      })
    ),
  ].filter(Boolean);
}

const ASHBY_TYPES = {
  LongText: "textarea",
  ValueSelect: "select",
  MultiValueSelect: "multi",
  Boolean: "boolean",
  File: "file",
  Date: "date",
  Number: "number",
};

export function ashbyFields(posting) {
  const entries = (form) => (form?.sections ?? []).flatMap((section) => section.fieldEntries ?? []);
  const read = (demographic) => (entry) =>
    entry.isHidden
      ? null
      : field({
          id: entry.field?.path ?? entry.id,
          label: entry.field?.title,
          type: ASHBY_TYPES[entry.field?.type] ?? "text",
          required: entry.isRequired,
          options: entry.field?.selectableValues ?? [],
          demographic,
        });
  return [
    ...entries(posting?.applicationForm).map(read(false)),
    ...(posting?.surveyForms ?? []).flatMap(entries).map(read(true)),
  ].filter(Boolean);
}

const WORKABLE_TYPES = {
  text: "text",
  email: "text",
  phone: "text",
  paragraph: "textarea",
  date: "date",
  number: "number",
  boolean: "boolean",
  file: "file",
  dropdown: "select",
  multiple: "multi",
};

export function workableFields(sections) {
  return (Array.isArray(sections) ? sections : [])
    .flatMap((section) => section.fields ?? [])
    // Work history and education groups are read off the CV by Workable.
    .filter((f) => WORKABLE_TYPES[f.type])
    .map((f) =>
      field({
        id: f.id,
        label: f.label,
        type: f.type === "dropdown" && f.singleOption === false ? "multi" : WORKABLE_TYPES[f.type],
        required: f.required,
        options: (f.options ?? []).map((o) => ({ label: o.value, value: o.name })),
      })
    );
}

const RECRUITEE_TYPES = {
  string: "text",
  text: "textarea",
  single_choice: "select",
  multi_choice: "multi",
  boolean: "boolean",
  legal: "boolean",
  file: "file",
  date: "date",
  number: "number",
  salary: "number",
};

export function recruiteeFields(offer) {
  const fixed = [
    field({ id: "name", label: "Full name", type: "text", required: true }),
    field({ id: "email", label: "Email", type: "text", required: true }),
  ];
  for (const [key, label, type] of [
    ["options_phone", "Phone", "text"],
    ["options_cv", "CV", "file"],
    ["options_cover_letter", "Cover letter", "file"],
    ["options_photo", "Photo", "file"],
  ]) {
    if (["required", "optional"].includes(offer?.[key])) {
      fixed.push(field({ id: key.replace("options_", ""), label, type, required: offer[key] === "required" }));
    }
  }
  const questions = (offer?.open_questions ?? [])
    .filter((q) => RECRUITEE_TYPES[q.kind])
    .map((q) =>
      field({
        id: `question_${q.id}`,
        label: q.body,
        type: RECRUITEE_TYPES[q.kind],
        required: q.required,
        options: (q.open_question_options ?? []).map((o) => ({ label: o.body, value: o.id })),
      })
    );
  return [...fixed, ...questions];
}

async function json(url, init) {
  const res = await fetch(url, {
    ...init,
    headers: { Accept: "application/json", ...init?.headers },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`form ${res.status}`);
  return res.json();
}

const ASHBY_FORM = "sections { title fieldEntries { ... on FormFieldEntry { id field isRequired isHidden } } }";
const ASHBY_QUERY = `query ApiJobPosting($organizationHostedJobsPageName: String!, $jobPostingId: String!) {
  jobPosting(organizationHostedJobsPageName: $organizationHostedJobsPageName, jobPostingId: $jobPostingId) {
    id
    locationName
    applicationForm { id ${ASHBY_FORM} }
    surveyForms { id ${ASHBY_FORM} }
  }
}`;

// Each loader resolves to { fields, location }.
const LOADERS = {
  greenhouse: async ({ slug, id }) => {
    const job = await json(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs/${id}?questions=true`);
    return { fields: greenhouseFields(job), location: job.location?.name };
  },
  ashby: async ({ slug, id }) => {
    const body = await json("https://jobs.ashbyhq.com/api/non-user-graphql?op=ApiJobPosting", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        operationName: "ApiJobPosting",
        variables: { organizationHostedJobsPageName: decodeURIComponent(slug), jobPostingId: id },
        query: ASHBY_QUERY,
      }),
    });
    const posting = body?.data?.jobPosting;
    return { fields: ashbyFields(posting), location: posting?.locationName };
  },
  workable: async ({ id }) => ({
    fields: workableFields(await json(`https://apply.workable.com/api/v1/jobs/${id}/form`)),
  }),
  recruitee: async ({ slug, id }) => {
    const { offer } = await json(`https://${slug}.recruitee.com/api/offers/${id}`);
    return { fields: recruiteeFields(offer), location: offer?.location, country: offer?.country_code };
  },
};

/** Which system a job link belongs to and the posting on it, or null when its form can't be read. */
export function formTarget(jobUrl) {
  const parsed = parseAtsUrl(jobUrl);
  if (!parsed || !LOADERS[parsed.source]) return null;
  const path = new URL(parsed.url).pathname.split("/").filter(Boolean);
  const at = { greenhouse: path.indexOf("jobs") + 1, ashby: 1, workable: path.indexOf("j") + 1, recruitee: 1 }[parsed.source];
  const id = path[at];
  return id ? { source: parsed.source, slug: encodeURIComponent(parsed.companySlug), id } : null;
}

/** The form behind a job link, or null when this system does not publish one. */
export async function loadApplyForm(jobUrl) {
  const target = formTarget(jobUrl);
  if (!target) return null;
  const { fields, location, country } = await LOADERS[target.source](target);
  if (!fields.length) throw new Error("form has no questions");
  return {
    source: target.source,
    country: countryFrom(country, location),
    fields: fields.filter((f) => f.label).slice(0, MAX_FIELDS),
  };
}
