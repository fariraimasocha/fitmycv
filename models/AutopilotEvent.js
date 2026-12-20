import mongoose from "mongoose";
import { defineModel } from "@/utils/connect";

// One row per job the autopilot touched. dedupeKey (the normalized apply URL)
// is unique per user, so two overlapping cron runs can never prepare or send
// the same application twice: the second insert loses on the unique index.
const autopilotEventSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    kind: {
      type: String,
      enum: ["claimed", "prepared", "emailed", "skipped", "failed"],
      required: true,
    },
    dedupeKey: { type: String, required: true },
    jobUrl: { type: String, default: "" },
    jobTitle: { type: String, default: "" },
    jobCompany: { type: String, default: "" },
    applicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Application",
    },
    tailoredCVId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TailoredCV",
    },
    channel: { type: String, enum: ["email", "ats", ""], default: "" },
    // Human readable outcome or failure reason, shown in the activity list.
    detail: { type: String, default: "" },
    contactEmail: { type: String, default: "" },
    gmailMessageId: { type: String, default: "" },
  },
  { timestamps: true }
);

autopilotEventSchema.index({ userId: 1, createdAt: -1 });
autopilotEventSchema.index({ userId: 1, dedupeKey: 1 }, { unique: true });

export default defineModel("AutopilotEvent", autopilotEventSchema);
