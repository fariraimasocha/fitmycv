// npm run check:apply-form
// Samples only: no network, no model.
import assert from "node:assert/strict";
import { ashbyFields, formTarget, greenhouseFields, recruiteeFields, workableFields } from "../lib/apply-form.js";
import {
  applyDrafts, applyUserAnswers, draftable, openQuestions, pickOption, questionKind, readProfile, resolveForm,
} from "../lib/apply-answers.js";

const yesNo = [{ label: "Yes", value: "1" }, { label: "No", value: "0" }];
const q = (label, type = "text", more = {}) => ({ id: label, label, type, required: true, options: [], ...more });
const cv = {
  basics: { name: "Ada Lovelace", email: "ada@example.com", phone: "123", location: "Harare, Zimbabwe", profiles: [{ network: "LinkedIn", url: "https://linkedin.com/in/ada" }] },
  work: [{ company: "Engine Co", position: "Analyst", endDate: "Present" }],
};
const profile = { workCountries: ["zw", "gb"], noticePeriod: "1 month", salaryExpectation: "60000", relocate: "yes" };
const fill = (field, over = {}) =>
  resolveForm({ country: over.country ?? "gb", fields: [field] }, { cv, profile: { ...profile, ...over.profile }, coverLetter: "Dear team" })[0];

// --- reading forms ---
assert.deepEqual(formTarget("https://job-boards.greenhouse.io/acme/jobs/42?x=1"), { source: "greenhouse", slug: "acme", id: "42" });
assert.equal(formTarget("https://jobs.ashbyhq.com/acme/id-1/application").id, "id-1");
assert.equal(formTarget("https://apply.workable.com/acme/j/AB12/").id, "AB12");
assert.equal(formTarget("https://jobs.lever.co/acme/1"), null, "Lever publishes no questions");
assert.equal(formTarget("https://evil.example/jobs/1"), null);

const gh = greenhouseFields({
  questions: [
    { label: "Resume/CV", required: true, fields: [{ name: "resume", type: "input_file" }, { name: "resume_text", type: "textarea" }] },
    { label: "Fluent?", required: true, fields: [{ name: "q1", type: "multi_value_single_select", values: [{ label: "Yes", value: 1 }] }] },
  ],
  compliance: [{ questions: [{ label: "Race", required: false, fields: [{ name: "race", type: "multi_value_single_select", values: [] }] }] }],
});
assert.deepEqual(gh.map((f) => [f.id, f.type, Boolean(f.demographic)]), [["resume", "file", false], ["q1", "select", false], ["race", "select", true]]);
assert.equal(ashbyFields({ applicationForm: { sections: [{ fieldEntries: [{ field: { path: "a", title: "A", type: "Boolean" }, isRequired: true }, { isHidden: true, field: {} }] }] } }).length, 1);
assert.equal(workableFields([{ fields: [{ id: "x", label: "X", type: "group" }, { id: "y", label: "Y", type: "dropdown", options: [{ name: "7", value: "Good" }] }] }])[0].options[0].label, "Good");
assert.deepEqual(recruiteeFields({ options_cv: "required", options_photo: "off", open_questions: [{ id: 1, kind: "infobox" }, { id: 2, kind: "string", body: "<p>Why?</p>", required: true }] }).map((f) => f.label), ["Full name", "Email", "CV", "Why?"]);

// --- the careful kinds win ---
for (const [label, kind] of [
  ["Will you require sponsorship for a visa?", "workPermission"],
  ["What are your salary expectations?", "salary"],
  ["Preferred pronouns:", "demographic"],
  ["Have you previously worked at bunq?", "personal"],
  ["Are you willing to travel?", "personal"],
  ["Has someone at Linear referred you for this role?", "personal"],
  ["I agree to the privacy policy", "consent"],
  ["Passport number", "sensitive"],
  ["What country do you currently live in?", "country"],
  ["What country are you based in?", "country"],
  ["Are you based in Ireland, Spain or Poland?", "basedIn"],
  ["Do you have 5+ years in enterprise sales?", "other"],
]) assert.equal(questionKind(q(label)), kind, label);

// --- facts ---
assert.equal(fill(q("First Name")).answer, "Ada");
assert.equal(fill(q("Last name")).answer, "Lovelace");
assert.equal(fill(q("LinkedIn Profile")).source, "cv");
assert.equal(fill(q("Notice Period")).answer, "1 month");
assert.equal(fill(q("Resume", "file")).status, "ready");
assert.equal(fill(q("Cover letter", "textarea")).answer, "Dear team");
assert.equal(fill(q("Country", "select", { options: [{ label: "Zambia" }, { label: "Zimbabwe" }] })).answer, "Zimbabwe");
assert.equal(resolveForm({ fields: [q("First Name")] }, { cv: { basics: { name: "Ada King Lovelace" } }, profile })[0].status, "needs_you", "three names are not split by guess");
assert.equal(fill(q("Expected salary", "number"), { profile: { salaryExpectation: "60k to 70k" } }).status, "needs_you", "a number field takes a number");

// --- work permission ---
const wp = (label, options = yesNo, over) => fill(q(label, "select", { options }), over).answer;
assert.equal(wp("Are you legally authorized to work in the United Kingdom?"), "Yes");
assert.equal(wp("Are you legally authorized to work in the United States?"), "No");
assert.equal(wp("Will you now or in the future require sponsorship?"), "No", "the job is in a country they can work in");
assert.equal(wp("Will you require visa sponsorship?", yesNo, { country: "us" }), "Yes");
assert.equal(wp("Are you eligible to work in the UK without sponsorship?"), "Yes", "'without' flips the sponsor reading");
assert.equal(wp("Are you authorized to work here, and do you need sponsorship?"), null, "two questions in one go to the user");
assert.equal(wp("Will you require sponsorship?", yesNo, { profile: { workCountries: [] } }), null, "nothing saved, nothing claimed");
assert.equal(wp("Will you require sponsorship?", [{ label: "I do not require visa sponsorship" }, { label: "I require visa sponsorship" }]), "I do not require visa sponsorship");
assert.equal(wp("Will you require sponsorship?", [{ label: "No" }, { label: "Yes, H-1B" }, { label: "Yes, other" }], { country: "us" }), null, "which visa is the user's call");

// --- where they live ---
assert.equal(fill(q("Are you based in Zambia or Zimbabwe?", "boolean")).answer, "Yes");
assert.equal(fill(q("Are you based in Ireland?", "boolean")).answer, "No");
assert.equal(fill(q("Are you based in a EU or equivalent timezone?", "boolean")).status, "needs_you");

// --- never filled, never drafted, never saved ---
for (const label of ["Gender", "Passport number", "I agree to the privacy policy", "Are you subject to a non-compete?"]) {
  const field = fill(q(label), { profile: { custom: [{ question: label, answer: "Yes" }] } });
  assert.equal(field.status, "needs_you", label);
  assert.equal(draftable(field), false, label);
  assert.equal(applyUserAnswers([field], [{ id: label, answer: "Yes" }]).save.length, 0, label);
}
assert.equal(draftable(fill(q("What are your salary expectations?"), { profile: { salaryExpectation: "" } })), false);

// --- options ---
assert.equal(pickOption(yesNo, "yes"), "Yes");
assert.equal(pickOption([{ label: "Yes, A" }, { label: "Yes, B" }], "yes"), null);
assert.equal(pickOption(yesNo, "maybe"), null);

// --- drafts need a real quote, a real option and no new numbers ---
const open = [q("Do you know Python?", "select", { options: yesNo }), q("Describe a project", "textarea")].map((f) => fill(f));
assert.ok(open.every(draftable));
const text = "Built a Python pipeline that cut costs by 20 percent.";
const draft = (answers) => applyDrafts(open, open, JSON.stringify({ answers }), text);
assert.equal(draft([{ i: 0, answer: "Yes", evidence: "built a python pipeline" }])[0].status, "draft");
assert.equal(draft([{ i: 0, answer: "Yes", evidence: "ten years of Python" }])[0].status, "needs_you", "made-up quote");
assert.equal(draft([{ i: 0, answer: "Expert", evidence: "Built a Python pipeline" }])[0].status, "needs_you", "not an option");
assert.equal(draft([{ i: 1, answer: "I saved 45 percent.", evidence: "Built a Python pipeline" }])[1].status, "needs_you", "new number");
assert.equal(applyDrafts(open, open, "nope", text), open);

// --- the user's own answers ---
const mine = applyUserAnswers([fill(q("Shoe size")), fill(q("Why Acme?")), fill(q("Pick", "select", { options: yesNo }))], [
  { id: "Shoe size", answer: "40" }, { id: "Why Acme?", answer: "Because" }, { id: "Pick", answer: "Maybe" },
], { company: "Acme" });
assert.deepEqual(mine.save, [{ question: "Shoe size", answer: "40" }], "questions about one company are not reused");
assert.deepEqual(mine.rejected, ["Pick"]);
assert.equal(openQuestions(mine.fields).length, 1);
assert.equal(fill(q("Shoe size"), { profile: { custom: mine.save } }).answer, "40", "a saved answer is used next time");
assert.equal(applyUserAnswers(mine.fields, [{ id: "Shoe size", answer: "" }]).fields[0].status, "needs_you", "clearing reopens it");

const read = readProfile({ country: "XX", workCountries: ["GB", "gb", "nope"], relocate: "maybe", custom: [{ question: "A?", answer: "1" }, { question: "a", answer: "2" }] });
assert.deepEqual([read.country, read.workCountries, read.relocate, read.custom], ["", ["gb"], "", [{ question: "a", answer: "2" }]]);

console.log("apply-form self-check OK");
