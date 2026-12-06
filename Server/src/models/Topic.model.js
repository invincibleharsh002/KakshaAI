import mongoose from "mongoose";

const topicSchema = new mongoose.Schema(
  {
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
    chapterNumber: {
      type: Number,
      required: true,
      min: 1,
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
    ncertSourceFile: {
      type: String,
      trim: true,
      default: "",
    },
  },
  { timestamps: true },
);

topicSchema.index({ board: 1, classLevel: 1, subject: 1, chapterNumber: 1 });

const Topic = mongoose.model("Topic", topicSchema);

export default Topic;
