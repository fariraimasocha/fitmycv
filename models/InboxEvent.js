import mongoose from "mongoose";
import { defineModel } from "@/utils/connect";

// One row per Gmail message the autopilot read, keyed by Gmail's message id so
// a re-run never processes the same email twice. Only headers, the snippet and
// the model's classification are stored, never the full body.
const inboxEventSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    gmailMessageId: { type: String, required: true },
    threadId: { type: String, default: "" },
    from: { type: String, default: "" },
    subject: { type: String, default: "" },
    receivedAt: { type: Date, default: null },
    // What the classifier decided the email is about.
    kind: {
      type: String,
      enum: ["confirmation", "screening", "interview", "offer", "rejection", "other"],
      default: "other",
    },
    company: { type: String, default: "" },
    role: { type: String, default: "" },
    confidence: { type: Number, default: 0 },
    applicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Application",
    },
    // processed: matched and applied. needs_review: no confident match, the
    // user links or ignores it. ignored: user dismissed it.
    state: {
      type: String,
      enum: ["processed", "needs_review", "ignored"],
      default: "processed",
    },
    appliedStatus: { type: String, default: "" },
    note: { type: String, default: "" },
  },
  { timestamps: true }
);

inboxEventSchema.index({ userId: 1, gmailMessageId: 1 }, { unique: true });
inboxEventSchema.index({ userId: 1, receivedAt: -1 });
inboxEventSchema.index({ userId: 1, state: 1 });

export default defineModel("InboxEvent", inboxEventSchema);
