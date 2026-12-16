import mongoose from "mongoose";
import { defineModel } from "@/utils/connect";

// One ranked job list per user, keyed by the CV version it was ranked from.
// CV matches cost a treg fetch and a score pass, so reloading the page reads
// this instead of paying again. The TTL index drops it after a day, and a stale
// cvUpdatedAt drops it sooner: a new CV invalidates the list.
const matchCacheSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    unique: true,
  },
  cvUpdatedAt: {
    type: Date,
    default: null,
  },
  // Public-safe job snapshots plus fit, matched and missing skills.
  jobs: {
    type: [mongoose.Schema.Types.Mixed],
    default: [],
  },
  cachedAt: {
    type: Date,
    default: Date.now,
  },
});

matchCacheSchema.index({ cachedAt: 1 }, { expireAfterSeconds: 24 * 60 * 60 });

export default defineModel("MatchCache", matchCacheSchema);
