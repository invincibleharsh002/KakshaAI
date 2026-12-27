import mongoose from "mongoose";

export const CBSE_MATHS_UNITS = [
  "Number Systems",
  "Algebra",
  "Coordinate Geometry",
  "Geometry",
  "Trigonometry",
  "Mensuration",
  "Statistics & Probability",
];

export const BLOOM_LEVELS = [
  "Remember",
  "Understand",
  "Apply",
  "Analyze",
  "Evaluate",
  "Create",
];

const topicSchema = new mongoose.Schema(
  {
    topicKey: {
      type: String,
      required: true,
      trim: true,
      unique: true,
      index: true,
    },
    board: {
      type: String,
      required: true,
      trim: true,
      default: "CBSE",
    },
    classLevel: {
      type: String,
      required: true,
      trim: true,
      default: "Class 10",
    },
    subject: {
      type: String,
      required: true,
      trim: true,
      default: "Mathematics",
    },
    chapterNo: {
      type: Number,
      required: true,
      min: 1,
      max: 20,
      index: true,
    },
    chapter: {
      type: String,
      required: true,
      trim: true,
    },
    topic: {
      type: String,
      required: true,
      trim: true,
    },
    unit: {
      type: String,
      enum: CBSE_MATHS_UNITS,
      required: true,
      default: "Algebra",
    },
    learningOutcome: {
      type: String,
      required: true,
      trim: true,
    },
    competencyTag: {
      type: String,
      required: true,
      trim: true,
      default: "Conceptual Understanding",
    },
    weightage: {
      type: Number,
      required: true,
      min: 1,
      max: 100,
    },
    bloomsFocus: {
      type: String,
      enum: BLOOM_LEVELS,
      required: true,
      default: "Apply",
    },
    ncertSourceFile: {
      type: String,
      trim: true,
      default: "",
    },
  },
  { timestamps: true },
);

topicSchema.pre("validate", function ensureTopicKey() {
  if (!this.topicKey && this.chapterNo != null && this.topic) {
    const slug = String(this.topic)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40);
    this.topicKey = `ch${String(this.chapterNo).padStart(2, "0")}.${slug || "topic"}`;
  }
});

topicSchema.index({ board: 1, classLevel: 1, subject: 1, chapterNo: 1 });
topicSchema.index({ unit: 1, chapterNo: 1 });

const Topic = mongoose.model("Topic", topicSchema);

export default Topic;
