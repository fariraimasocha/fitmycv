// Self check for the pure Autopilot rules and the Gmail MIME builder.
//
// Run: pnpm check:autopilot

import assert from "node:assert/strict";
import {
  applicationEmailCandidates,
  findApplicationEmail,
  isAutoSendable,
  nextApplicationStatus,
  normalizeApplyUrl,
  pickApplicationMatch,
  readAutopilotSettings,
  startOfUtcDay,
} from "../lib/autopilot-rules.js";
import {
  buildMimeMessage,
  encodeHeader,
  safeFilename,
  toBase64Url,
} from "../lib/gmail-mime.js";
import { detectAts } from "../lib/ats-detect.js";
import { buildCvPdf, pdfSafe } from "../lib/cv-pdf.js";
import { autopilotAppliedEmail } from "../lib/autopilot-email.js";

// One key per posting, whatever the tracking noise.
assert.equal(
  normalizeApplyUrl("https://www.Acme.com/jobs/123/?utm_source=digest&utm_medium=email#top"),
  "acme.com/jobs/123"
);
assert.equal(normalizeApplyUrl("https://acme.com/jobs/123"), "acme.com/jobs/123");
assert.equal(normalizeApplyUrl("not a url"), "not a url");

// Only application addresses count, ranked by the address and its neighbours.
const emailOf = (text) => findApplicationEmail(text)?.email ?? null;
assert.equal(emailOf("Questions? support@acme.com. Apply: jobs@acme.com"), "jobs@acme.com");
assert.equal(emailOf("Careers: CAREERS@ACME.COM"), "careers@acme.com");
assert.equal(emailOf("noreply@acme.com"), null);
assert.deepEqual(
  applicationEmailCandidates("support@acme.com or jobs@acme.com").map((c) => c.email),
  ["jobs@acme.com", "support@acme.com"]
);

// A generic inbox is shown, but never emailed on the user's behalf.
assert.equal(emailOf("noreply@acme.com or support@acme.com"), "support@acme.com");
assert.equal(isAutoSendable(findApplicationEmail("noreply@acme.com or support@acme.com")), false);
assert.equal(isAutoSendable(findApplicationEmail("hello@acme.com")), false);

// An explicit instruction lifts an address, and only a real application
// channel is auto-sendable.
assert.equal(emailOf("Send your CV to jane.smith@acme.com for this role."), "jane.smith@acme.com");
assert.equal(isAutoSendable(findApplicationEmail("Send your CV to jane.smith@acme.com for this role.")), false);
assert.equal(isAutoSendable(findApplicationEmail("Send your CV to hr@acme.com")), true);
assert.equal(isAutoSendable(findApplicationEmail("jobs@acme.com")), true);

// Forward only, never out of a closed application, a repeat is not a move.
assert.equal(nextApplicationStatus("evaluated", "applied"), "applied");
assert.equal(nextApplicationStatus("applied", "applied"), null);
assert.equal(nextApplicationStatus("interviewing", "screening"), null);
assert.equal(nextApplicationStatus("applied", "rejected"), "rejected");
assert.equal(nextApplicationStatus("rejected", "interviewing"), null);
assert.equal(nextApplicationStatus("rejected", "rejected"), null);

// Company is the strongest signal, role words break ties.
const applications = [
  { _id: "1", jobTitle: "Frontend Engineer", jobCompany: "Acme Inc" },
  { _id: "2", jobTitle: "Backend Engineer", jobCompany: "Acme" },
  { _id: "3", jobTitle: "Designer", jobCompany: "Globex" },
];
assert.equal(
  pickApplicationMatch(applications, { company: "Acme, Inc.", role: "Frontend Engineer" }).application?._id,
  "1"
);
assert.deepEqual(pickApplicationMatch(applications, { company: "Unknown", role: "" }), {
  application: null,
  ambiguous: false,
});
const tied = [
  { _id: "a", jobTitle: "Engineer", jobCompany: "Acme" },
  { _id: "b", jobTitle: "Engineer", jobCompany: "Acme" },
];
assert.equal(pickApplicationMatch(tied, { company: "Acme", role: "Engineer" }).ambiguous, true);

assert.deepEqual(readAutopilotSettings(undefined), {
  enabled: false,
  mode: "prepare",
  minScore: 60,
  dailyCap: 3,
  excludedCompanies: [],
  hideHowItWorks: false,
});

// The daily cap window is the calendar day, or a 9:00 run would still count
// yesterday's applications and never have room.
assert.equal(startOfUtcDay(new Date("2026-12-20T12:34:56Z")).toISOString(), "2026-12-20T00:00:00.000Z");
assert.equal(startOfUtcDay(new Date("2026-12-20T00:00:00Z")).toISOString(), "2026-12-20T00:00:00.000Z");

// MIME: headers present, newlines in a value cannot inject a header, the
// attachment is there, and the whole message base64url-encodes.
assert.equal(encodeHeader("Hello"), "Hello");
assert.match(encodeHeader("Héllo"), /^=\?UTF-8\?B\?/);
assert.ok(!encodeHeader("Hi\r\nBcc: evil@example.com").includes("\n"));
assert.equal(safeFilename("CV: Acme / Engineer ✨"), "CV-Acme-Engineer");

const mime = buildMimeMessage({
  from: "me@example.com",
  to: "jobs@acme.com",
  subject: "Application for Engineer",
  text: "Hello there",
  attachments: [
    { filename: "CV.pdf", contentType: "application/pdf", content: new Uint8Array([37, 80, 68, 70]) },
  ],
});
assert.match(mime, /^From: me@example\.com\r\n/m);
assert.match(mime, /Subject: Application for Engineer/);
assert.match(mime, /Content-Disposition: attachment; filename="CV.pdf"/);
assert.match(mime, /Content-Type: multipart\/mixed; boundary="/);
assert.ok(mime.endsWith("--\r\n"));

const raw = toBase64Url(mime);
assert.ok(!/[+/=]/.test(raw));

// The ATS hint in the submission pack keys off the vendor behind the link.
assert.equal(detectAts("https://boards.greenhouse.io/acme/jobs/123")?.id, "greenhouse");
assert.equal(detectAts("https://jobs.lever.co/acme/abc-123")?.id, "lever");
assert.equal(detectAts("https://acme.wd5.myworkdayjobs.com/en-US/careers/job/123")?.id, "workday");
assert.equal(detectAts("https://jobs.ashbyhq.com/acme/123")?.id, "ashby");
assert.equal(detectAts("https://stripe.com/jobs/listing/123"), null);
assert.equal(detectAts("not a url"), null);

// The attached CV: a real PDF for a full CV, a CV in another script that the
// standard fonts cannot draw, and an empty one. All three must produce a
// valid file instead of throwing.
const isPdf = (bytes) => new TextDecoder().decode(bytes.slice(0, 5)) === "%PDF-";

const full = await buildCvPdf({
  basics: {
    name: "Farirai Masocha",
    label: "Software Engineer",
    email: "farirai@example.com",
    phone: "+263 77 000 0000",
    location: "Harare, Zimbabwe",
    summary: "Engineer who ships web products. ".repeat(12),
    profiles: [{ network: "GitHub", url: "https://github.com/example" }],
  },
  work: [
    {
      company: "Acme",
      position: "Senior Engineer",
      location: "Remote",
      startDate: "2023",
      endDate: "Present",
      description: "Built things.\nReduced latency by 40% with a cache.\nLed four engineers.",
    },
  ],
  education: [{ institution: "University of Zimbabwe", degree: "BSc Computer Science", startDate: "2015", endDate: "2019" }],
  skills: [{ category: "Languages", skills: ["JavaScript", "Python"] }],
  certifications: [{ name: "AWS Certified", issuer: "Amazon", date: "2024" }],
});
assert.ok(isPdf(full));
assert.ok(full.length > 1000);

const otherScript = await buildCvPdf({
  basics: { name: "张三", summary: "工程师，专注前端开发。" },
  work: [{ position: "工程师", company: "Acme", description: "负责产品开发。" }],
});
assert.ok(isPdf(otherScript));

const empty = await buildCvPdf({});
assert.ok(isPdf(empty));

assert.equal(pdfSafe("“Smart” quotes — and a dash •"), '"Smart" quotes - and a dash -');
assert.equal(pdfSafe("张三"), "");

// The "Autopilot applied for you" email names the role, the address it went
// to and the application link, with no dash punctuation.
const notice = autopilotAppliedEmail({
  userName: "Farirai Masocha",
  jobTitle: "Frontend Engineer",
  company: "Acme",
  contactEmail: "jobs@acme.com",
  applicationId: "abc123",
  unsubscribeUrl: "https://www.fitmycv.link/api/unsubscribe?u=1&s=x",
});
assert.match(notice.subject, /Autopilot applied to Frontend Engineer at Acme/);
assert.match(notice.html, /jobs@acme\.com/);
assert.match(notice.html, /\/dashboard\/applications\/abc123/);
assert.match(notice.text, /Frontend Engineer/);
assert.ok(!/[\u2014\u2013]/.test(notice.subject + notice.text));

console.log("check:autopilot ok");
