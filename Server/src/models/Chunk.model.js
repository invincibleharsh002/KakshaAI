import mongoose from "mongoose";

const chunkSchema = new mongoose.Schema(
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
      default: null,
    },
    chapterTitle: {
      type: String,
      required: true,
      trim: true,
    },
    sourceFile: {
      type: String,
      required: true,
      trim: true,
    },
    relativePath: {
      type: String,
      required: true,
      trim: true,
    },
    sourceType: {
      type: String,
      enum: [
        "ncert-chapter",
        "competency-bank",
        "question-bank",
        "board-paper",
        "course-resource",
        "teacher-resource",
      ],
      required: true,
      default: "ncert-chapter",
    },
    chunkIndex: {
      type: Number,
      required: true,
      min: 0,
    },
    pageNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    heading: {
      type: String,
      trim: true,
      default: "",
    },
    content: {
      type: String,
      required: true,
      trim: true,
    },
    wordCount: {
      type: Number,
      required: true,
      min: 1,
    },
    embedding: {
      type: [Number],
      default: undefined,
    },
  },
  { timestamps: true },
);

chunkSchema.index({ subject: 1, chapterNumber: 1, sourceFile: 1, chunkIndex: 1 });
chunkSchema.index({ heading: "text", content: "text", chapterTitle: "text" });

const Chunk = mongoose.model("Chunk", chunkSchema);

export default Chunk;
