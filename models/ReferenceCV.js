import mongoose from "mongoose";
import { defineModel } from "@/utils/connect";

const referenceCVSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    basics: {
      name: String,
      label: String,
      email: String,
      phone: String,
      summary: String,
      location: String,
      profiles: [
        {
          network: String,
          url: String,
        },
      ],
    },
    work: [
      {
        company: String,
        position: String,
        location: String,
        startDate: String,
        endDate: String,
        description: String,
      },
    ],
    education: [
      {
        institution: String,
        degree: String,
        fieldOfStudy: String,
        startDate: String,
        endDate: String,
      },
    ],
    certifications: [
      {
        name: String,
        issuer: String,
        date: String,
      },
    ],
    references: [
      {
        name: String,
        title: String,
        company: String,
        email: String,
        phone: String,
      },
    ],
    skills: [
      {
        category: String,
        skills: [String],
      },
    ],
    rawText: String,
    // Answers to "the posting asks for this, have you done it?". A yes is
    // also written onto skills and work above. This is the record of who said
    // so and when, and a no stops the question coming back.
    confirmations: [
      {
        _id: false,
        term: String,
        answer: { type: String, enum: ["yes", "no"] },
        company: String,
        line: String,
        at: { type: Date, default: Date.now },
      },
    ],
    template: { type: String, default: "modern" },
    templateStyle: {
      color: { type: String, default: "black" },
      font: { type: String, default: "dm-sans" },
      dividers: { type: Boolean, default: true },
      indent: { type: Boolean, default: false },
    },
  },
  { timestamps: true }
);

export default defineModel("ReferenceCV", referenceCVSchema);
