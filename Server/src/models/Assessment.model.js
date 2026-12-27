import mongoose from "mongoose";
import { QUESTION_TYPES } from "./Question.model.js";

const blueprintSectionSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    type: {
      type: String,
      enum: QUESTION_TYPES,
      required: true,
    },
    allowedTypes: {
      type: [
        {
          type: String,
          enum: QUESTION_TYPES,
        },
      ],
      default: undefined,
    },
    count: {
      type: Number,
      required: true,
      min: 1,
    },
    marksEach: {
      type: Number,
      required: true,
      min: 1,
    },
    bloomMix: {
      type: Map,
      of: Number,
      default: undefined,
    },
    chapters: {
      type: [Number],
      default: undefined,
    },
  },
  { _id: false },
);

const assessmentSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    class: {
      type: String,
      required: true,
      trim: true,
      default: "Class X",
    },
    subject: {
      type: String,
      required: true,
      trim: true,
      default: "Mathematics (Standard)",
    },
    blueprint: {
      sections: {
        type: [blueprintSectionSchema],
        required: true,
      },
    },
    questionIds: {
      type: [mongoose.Schema.Types.ObjectId],
      ref: "Question",
      default: [],
    },
    totalMarks: {
      type: Number,
      required: true,
      min: 0,
    },
    omrLayout: {
      type: mongoose.Schema.Types.Mixed,
      default: undefined,
    },
    omrSets: {
      type: mongoose.Schema.Types.Mixed,
      default: undefined,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: { createdAt: false, updatedAt: true } },
);

assessmentSchema.index({ class: 1, subject: 1, createdAt: -1 });

const Assessment = mongoose.model("Assessment", assessmentSchema);

export default Assessment;
