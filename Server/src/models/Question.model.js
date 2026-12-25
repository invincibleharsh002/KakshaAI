import mongoose from "mongoose";
import { BLOOM_LEVELS } from "./Topic.model.js";

export const QUESTION_TYPES = [
  "mcq",
  "assertion_reason",
  "vsa",
  "sa",
  "la",
  "case",
];

export const QUESTION_DIFFICULTIES = ["easy", "medium", "hard"];
export const QUESTION_STATUSES = ["draft", "approved"];
export const QUESTION_SOURCES = ["seed", "ai", "teacher"];

const questionSchema = new mongoose.Schema(
  {
    topicId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Topic",
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: QUESTION_TYPES,
      required: true,
    },
    text: {
      type: String,
      required: true,
      trim: true,
    },
    caseStudy: {
      type: String,
      trim: true,
      default: undefined,
    },
    options: {
      type: [String],
      default: [],
    },
    answer: {
      type: String,
      required: true,
      trim: true,
    },
    explanation: {
      type: String,
      trim: true,
      default: "",
    },
    marks: {
      type: Number,
      required: true,
      min: 1,
      max: 20,
    },
    bloomLevel: {
      type: String,
      enum: BLOOM_LEVELS,
      required: true,
    },
    competencyTag: {
      type: String,
      required: true,
      trim: true,
      default: "Conceptual Understanding",
    },
    difficulty: {
      type: String,
      enum: QUESTION_DIFFICULTIES,
      required: true,
      default: "medium",
    },
    status: {
      type: String,
      enum: QUESTION_STATUSES,
      required: true,
      default: "draft",
      index: true,
    },
    source: {
      type: String,
      enum: QUESTION_SOURCES,
      required: true,
      default: "teacher",
    },
  },
  { timestamps: true },
);

questionSchema.index({ status: 1, type: 1, marks: 1, bloomLevel: 1 });
questionSchema.index({ topicId: 1, type: 1, status: 1 });

const Question = mongoose.model("Question", questionSchema);

export default Question;
