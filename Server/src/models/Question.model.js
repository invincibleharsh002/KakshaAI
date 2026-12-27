import mongoose from "mongoose";
import Topic, { BLOOM_LEVELS, CBSE_MATHS_UNITS } from "./Topic.model.js";

export const QUESTION_TYPES = [
  "mcq",
  "assertion_reason",
  "vsa",
  "sa",
  "la",
  "case",
];

export const QUESTION_DIFFICULTIES = ["easy", "medium", "hard"];
export const QUESTION_STATUSES = ["draft", "approved", "invalid", "rejected"];
export const QUESTION_SOURCES = ["seed", "ai", "teacher"];
export const OPTION_KEYS = ["A", "B", "C", "D"];
export const SUBPART_LABELS = ["i", "ii", "iii"];

const optionSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      enum: OPTION_KEYS,
      required: true,
    },
    text: {
      type: String,
      required: true,
      trim: true,
    },
  },
  { _id: false },
);

const markingStepSchema = new mongoose.Schema(
  {
    step: {
      type: String,
      required: true,
      trim: true,
    },
    marks: {
      type: Number,
      required: true,
      min: 0,
      max: 20,
    },
  },
  { _id: false },
);

const figureSpecSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      required: true,
      trim: true,
    },
    params: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  { _id: false },
);

const caseSubPartAlternativeSchema = new mongoose.Schema(
  {
    text: {
      type: String,
      required: true,
      trim: true,
    },
    answerKey: {
      type: String,
      required: true,
      trim: true,
    },
    solutionSteps: {
      type: [String],
      default: [],
    },
  },
  { _id: false },
);

const caseSubPartSchema = new mongoose.Schema(
  {
    label: {
      type: String,
      enum: SUBPART_LABELS,
      required: true,
    },
    text: {
      type: String,
      required: true,
      trim: true,
    },
    marks: {
      type: Number,
      required: true,
      min: 1,
      max: 4,
    },
    answerKey: {
      type: String,
      required: true,
      trim: true,
    },
    solutionSteps: {
      type: [String],
      default: [],
    },
    alternative: {
      type: caseSubPartAlternativeSchema,
      default: undefined,
    },
  },
  { _id: false },
);

const caseStudySchema = new mongoose.Schema(
  {
    passage: {
      type: String,
      required: true,
      trim: true,
    },
    figureSpec: {
      type: figureSpecSchema,
      default: undefined,
    },
    subParts: {
      type: [caseSubPartSchema],
      default: [],
    },
  },
  { _id: false },
);

const alternativeSchema = new mongoose.Schema(
  {
    stem: {
      type: String,
      required: true,
      trim: true,
    },
    answerKey: {
      type: String,
      required: true,
      trim: true,
    },
    solutionSteps: {
      type: [String],
      default: [],
    },
    figureSpec: {
      type: figureSpecSchema,
      default: undefined,
    },
  },
  { _id: false },
);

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
    stem: {
      type: String,
      required: true,
      trim: true,
    },
    text: {
      type: String,
      trim: true,
      default: "",
    },
    options: {
      type: [optionSchema],
      default: [],
    },
    answerKey: {
      type: String,
      required: true,
      trim: true,
    },
    answer: {
      type: String,
      trim: true,
      default: "",
    },
    solutionSteps: {
      type: [String],
      default: [],
    },
    markingScheme: {
      type: [markingStepSchema],
      default: [],
    },
    figureSpec: {
      type: figureSpecSchema,
      default: undefined,
    },
    assertion: {
      type: String,
      trim: true,
      default: undefined,
    },
    reason: {
      type: String,
      trim: true,
      default: undefined,
    },
    caseStudy: {
      type: caseStudySchema,
      default: undefined,
    },
    alternative: {
      type: alternativeSchema,
      default: undefined,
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
    competencyBased: {
      type: Boolean,
      default: false,
      index: true,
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
    chapterNo: {
      type: Number,
      required: true,
      min: 1,
      max: 20,
      index: true,
    },
    unit: {
      type: String,
      enum: CBSE_MATHS_UNITS,
      required: true,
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
    validationErrors: {
      type: [String],
      default: [],
    },
    embedding: {
      type: [Number],
      default: undefined,
    },
    verification: {
      expression: { type: String, trim: true, default: "" },
      expected: { type: mongoose.Schema.Types.Mixed, default: undefined },
    },
    validatorReport: {
      type: mongoose.Schema.Types.Mixed,
      default: undefined,
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: "",
    },
    generationMeta: {
      model: { type: String, trim: true, default: "" },
      promptVersion: { type: String, trim: true, default: "" },
      generatedAt: { type: Date, default: undefined },
    },
  },
  { timestamps: true },
);

questionSchema.pre("validate", async function syncLegacyAndDeriveFromTopic() {
  if (this.stem && !this.text) {
    this.text = this.stem;
  } else if (this.text && !this.stem) {
    this.stem = this.text;
  }

  if (this.answerKey && !this.answer) {
    this.answer = this.answerKey;
  } else if (this.answer && !this.answerKey) {
    this.answerKey = this.answer;
  }

  if (this.type === "assertion_reason" && !this.stem && this.assertion && this.reason) {
    this.stem = `Assertion (A): ${this.assertion}\nReason (R): ${this.reason}`;
    this.text = this.stem;
  }

  // Always derive chapterNo and unit from the referenced Topic when DB is connected
  // so callers can never persist inconsistent chapterNo/unit values.
  if (this.topicId && mongoose.connection.readyState === 1) {
    const topicDoc = await Topic.findById(this.topicId)
      .select("chapterNo unit")
      .lean();
    if (topicDoc) {
      this.chapterNo = topicDoc.chapterNo;
      this.unit = topicDoc.unit;
    }
  }
});

questionSchema.index({ status: 1, type: 1, marks: 1, bloomLevel: 1 });
questionSchema.index({ status: 1, chapterNo: 1, type: 1, marks: 1 });
questionSchema.index({ topicId: 1, type: 1, status: 1 });

const Question = mongoose.model("Question", questionSchema);

export default Question;
