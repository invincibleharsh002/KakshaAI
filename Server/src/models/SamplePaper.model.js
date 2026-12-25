import mongoose from "mongoose";

const citationSchema = new mongoose.Schema(
  {
    kind: { type: String, enum: ["ncert", "pyq", "syllabus"], required: true },
    sourceFile: { type: String, default: "" },
    relativePath: { type: String, default: "" },
    pageNumber: Number,
    year: Number,
    pyqId: String,
    excerpt: { type: String, default: "" },
  },
  { _id: false },
);

const questionSchema = new mongoose.Schema(
  {
    section: { type: String, required: true },
    questionNumber: { type: String, required: true },
    type: { type: String, required: true },
    chapterNumber: Number,
    chapterTitle: { type: String, default: "" },
    prompt: { type: String, required: true },
    marks: { type: Number, required: true, min: 0 },
    answer: { type: String, default: "" },
    markingScheme: { type: String, default: "" },
    citations: { type: [citationSchema], default: [] },
    status: {
      type: String,
      enum: ["draft", "approved", "rejected"],
      default: "draft",
    },
    duplicateWarning: { type: Boolean, default: false },
  },
  { _id: true },
);

const samplePaperSchema = new mongoose.Schema(
  {
    board: { type: String, required: true, default: "CBSE" },
    classLevel: { type: String, required: true, default: "Class 10" },
    subject: { type: String, required: true },
    examYear: { type: Number, required: true },
    patternPreset: { type: String, required: true },
    totalMarks: { type: Number, required: true, min: 1 },
    durationMinutes: { type: Number, required: true, min: 1 },
    blueprint: { type: mongoose.Schema.Types.Mixed, required: true },
    referencedPyqIds: { type: [mongoose.Schema.Types.ObjectId], default: [] },
    chapterWeightages: { type: mongoose.Schema.Types.Mixed, default: [] },
    sections: { type: [questionSchema], default: [] },
    status: {
      type: String,
      enum: ["draft", "approved", "archived"],
      default: "draft",
    },
    validation: {
      marksSumValid: { type: Boolean, default: false },
      duplicateWarnings: { type: Number, default: 0 },
      answerKeyValid: { type: Boolean, default: false },
      formatValid: { type: Boolean, default: false },
    },
    auditReferences: { type: [mongoose.Schema.Types.ObjectId], default: [] },
  },
  { timestamps: true },
);

samplePaperSchema.index({ board: 1, classLevel: 1, subject: 1, status: 1 });

export default mongoose.model("SamplePaper", samplePaperSchema);
