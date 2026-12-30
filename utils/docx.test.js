import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildDocx } from "./docx.js";

const open = async (payload) => {
  const file = join(mkdtempSync(join(tmpdir(), "docx-")), "cv.docx");
  writeFileSync(file, Buffer.from(await buildDocx(payload).arrayBuffer()));
  execFileSync("unzip", ["-tq", file]); // throws on a bad checksum or size
  return execFileSync("unzip", ["-p", file, "word/document.xml"], { encoding: "utf8" });
};

test("CV: every section, real bullets, and text that is not valid XML", async () => {
  const body = await open({
    kind: "cv",
    data: {
      basics: { name: "Zoë <Smith> & Co", email: "z@example.com", profiles: [{ network: "LinkedIn", url: "linkedin.com/in/z" }], summary: "Bad\u0000char \ud800 here" },
      work: [{ position: "Analyst", company: "Acme", startDate: "2021-08", endDate: "Present", description: "Cut costs by 5%\n• Built <reports>" }],
      education: [{ institution: "UCL", degree: "BSc", endDate: "2018" }],
      certifications: [{ name: "PMP", date: "2022" }],
      references: [{ name: "Ada", email: "a@example.com" }],
      skills: [{ category: "Tools", skills: ["SQL", "R&D"] }],
    },
  });
  for (const text of ["Zoë &lt;Smith&gt; &amp; Co", "linkedin.com/in/z", "Badchar  here", "2021-08 - Present", "Built &lt;reports&gt;", "UCL", "PMP", "Ada", "SQL, R&amp;D"]) {
    assert.ok(body.includes(text), text);
  }
  assert.equal(body.split('w:val="ListBullet"').length - 1, 2);
});

test("cover letter and an empty CV still open", async () => {
  const body = await open({ kind: "cover-letter", content: "Dear team,\n\nFirst.\nSecond.", meta: { name: "Ada", jobTitle: "Analyst", jobCompany: "Acme" } });
  assert.ok(body.includes("Analyst at Acme") && body.includes("Second."));
  assert.ok((await open({ kind: "cv", data: {} })).includes("<w:body>"));
});
