// Sends every EcoCash payment that's already paid to Analytika, once, so the
// ones from before lib/analytika.js existed show up too. Safe to re-run.
//
// Run: node --env-file=.env.local scripts/analytika-ecocash-backfill.mjs
// Needs MONGODB_URI, ANALYTIKA_URL and ANALYTIKA_API_KEY.

import mongoose from "mongoose";
import { reportEcocashToAnalytika } from "../lib/analytika.js";

for (const k of ["MONGODB_URI", "ANALYTIKA_URL", "ANALYTIKA_API_KEY"]) {
  if (!process.env[k]) throw new Error(`${k} is not set. Run with: node --env-file=.env.local`);
}

await mongoose.connect(process.env.MONGODB_URI);
const db = mongoose.connection;
const paid = await db.collection("ecocashpayments").find({ status: "paid" }).toArray();
let sent = 0;
for (const p of paid) {
  const user = await db.collection("users").findOne({ _id: p.userId }, { projection: { email: 1, name: 1 } });
  try {
    await reportEcocashToAnalytika(p, user);
    sent++;
  } catch (error) {
    console.error(`${p.referenceNumber}:`, error.message);
  }
}
console.log(`Sent ${sent} of ${paid.length} paid EcoCash payments to Analytika.`);
await mongoose.disconnect();
