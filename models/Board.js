import mongoose from "mongoose";
import { defineModel } from "@/utils/connect";

// Employers the job crawl reads, one row per job board. Kept apart from Job so
// a board stays known after its last posting closes. The key is the _id
// (boardKey in lib/job-crawler.js), so it is unique without another index.
const boardSchema = new mongoose.Schema(
  {
    _id: String,
    source: { type: String, required: true },
    companySlug: { type: String, required: true },
    // Workday only: the server and the career site on it.
    host: { type: String },
    site: { type: String },
    company: { type: String },
    // The crawl takes whichever board has been due the longest.
    nextDueAt: { type: Date, default: () => new Date(0) },
    lastCheckedAt: { type: Date },
    // Open postings at the last visit.
    lastCount: { type: Number },
    failures: { type: Number, default: 0 },
    lastError: { type: String },
  },
  { timestamps: true }
);

boardSchema.index({ nextDueAt: 1 });

export default defineModel("Board", boardSchema);
