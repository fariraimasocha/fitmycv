// Self check for lib/cv-field.js. Run: npm run check:cv-field
import assert from "node:assert/strict";
import { isOneField, readField, sameFieldOn, setField } from "../lib/cv-field.js";

const cv = {
  basics: { name: "Ada", email: "" },
  work: [
    { company: "Acme", position: "Engineer", startDate: "Mar 2022", endDate: "" },
    { company: "Beta", position: "Engineer", startDate: "2019-06", endDate: "" },
  ],
  education: [],
};
const read = (path, value) => readField(cv, { path, value });

assert.equal(read("work.0.endDate", "Present").value, "Present");
assert.equal(read("work.0.endDate", "2024-05").value, "May 2024", "keeps the entry's date style");
assert.equal(read("work.1.endDate", "2024-05").value, "2024-05");
assert.equal(read("work.0.endDate", "2021-05").code, "order");
assert.equal(read("work.0.endDate", "soon").code, "date");
assert.equal(read("work.0.startDate", "Present").code, "date");
assert.equal(read("basics.email", "nope").code, "email");
assert.equal(read("basics.email", " ").code, "empty");

// Nothing outside the allowed fields, and no entry that is not there.
for (const path of ["work.0.description", "work.7.endDate", "basics.__proto__", "userId", "unlockedAt", "work.0.endDate.x", "", null, { $gt: "" }]) {
  assert.equal(readField(cv, { path, value: "Present" }).code, "path", String(path));
}
assert.equal(readField(cv, null).code, "empty");
assert.ok(isOneField("work.2.endDate") && !isOneField("work") && !isOneField("work.2.description"));

const change = read("work.0.endDate", "Present");
assert.equal(setField(cv, change).work[0].endDate, "Present");
assert.equal(cv.work[0].endDate, "", "input is not mutated");

// My CV may hold its jobs in another order. A twin or a changed date is left alone.
assert.equal(sameFieldOn({ work: [cv.work[1], cv.work[0]] }, cv, change).index, 1);
assert.equal(sameFieldOn({ work: [cv.work[0], cv.work[0]] }, cv, change), null);
assert.equal(sameFieldOn({ work: [{ ...cv.work[0], endDate: "2023-01" }] }, cv, change), null);

console.log("cv field: ok");
