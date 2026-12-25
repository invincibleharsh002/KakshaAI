import mongoose from "mongoose";

const pyqPaperSchema = new mongoose.Schema(
  {
    board: { type: String, required: true, default: "CBSE", trim: true },
    classLevel: { type: String, required: true, default: "Class 10", trim: true },
    subject: { type: String, required: true, trim: true },
    year: { type: Number, required: true, min: 2000, max: 2100 },
    paperCode: { type: String, required: true, trim: true },
    originalName: { type: String, required: true, trim: true },
    storagePath: { type: String, required: true, trim: true },
    mimeType: { type: String, required: true, trim: true },
    sizeBytes: { type: Number, required: true, min: 1 },
    sha256: { type: String, required: true, unique: true, index: true },
    parsingStatus: {
      type: String,
      enum: ["pending", "processing", "parsed", "failed", "unsupported"],
      default: "pending",
    },
    parsedQuestions: {
      type: [
        {
          questionNumber: String,
          text: String,
          marks: Number,
          section: String,
          chapterNumber: Number,
        },
      ],
      default: [],
    },
    parsingError: { type: String, default: "" },
  },
  { timestamps: true },
);

pyqPaperSchema.index({ board: 1, classLevel: 1, subject: 1, year: -1 });

export default mongoose.model("PyqPaper", pyqPaperSchema);
