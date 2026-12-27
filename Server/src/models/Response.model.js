import mongoose from "mongoose";

const responseItemSchema = new mongoose.Schema(
  {
    questionNumber: { type: Number, required: true, min: 1 },
    questionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Question",
      default: null,
    },
    chapterNo: { type: Number, default: null },
    topicId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Topic",
      default: null,
    },
    marked: { type: String, default: "" },
    correctKey: { type: String, default: "" },
    status: {
      type: String,
      enum: ["correct", "incorrect", "blank", "multiple"],
      required: true,
    },
    marksAwarded: { type: Number, required: true, default: 0 },
    maxMarks: { type: Number, required: true, default: 1 },
    confidence: { type: Number, min: 0, max: 1, default: 1 },
    flagged: { type: Boolean, default: false },
  },
  { _id: false },
);

/**
 * Pseudonymous OMR/Objective Response record.
 * Privacy rule: NEVER stores student names or raw images unless explicitly opted in.
 * studentId is a salted SHA-256 hash of (rollNumber + classSalt).
 */
const responseSchema = new mongoose.Schema(
  {
    assessmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Assessment",
      required: true,
      index: true,
    },
    studentId: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    setCode: {
      type: String,
      required: true,
      trim: true,
      default: "A",
    },
    items: {
      type: [responseItemSchema],
      default: [],
    },
    totalScore: { type: Number, required: true, default: 0 },
    maxScore: { type: Number, required: true, default: 0 },
    correctCount: { type: Number, default: 0 },
    incorrectCount: { type: Number, default: 0 },
    blankCount: { type: Number, default: 0 },
    multipleCount: { type: Number, default: 0 },
    flags: { type: [String], default: [] },
    scoringConfig: {
      negativeMarking: { type: Number, default: 0 },
      blankCountsAsZero: { type: Boolean, default: true },
    },
    source: {
      type: String,
      enum: ["omr", "csv", "manual"],
      default: "omr",
    },
  },
  { timestamps: true },
);

responseSchema.index({ assessmentId: 1, studentId: 1 }, { unique: true });

const Response = mongoose.model("Response", responseSchema);

export default Response;
