import mongoose from "mongoose";

const chunkSchema = new mongoose.Schema(
  {
    topicId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Topic",
      default: null,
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
      default: null,
      index: true,
    },
    chapterNumber: {
      type: Number,
      default: null,
    },
    chapter: {
      type: String,
      trim: true,
      default: "",
    },
    chapterTitle: {
      type: String,
      trim: true,
      default: "",
    },
    heading: {
      type: String,
      trim: true,
      default: "",
    },
    text: {
      type: String,
      required: true,
      trim: true,
    },
    content: {
      type: String,
      trim: true,
      default: "",
    },
    embedding: {
      type: [Number],
      default: undefined,
    },
    tokenCount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    wordCount: {
      type: Number,
      min: 0,
      default: 0,
    },
    source: {
      type: String,
      required: true,
      trim: true,
      default: "ncert",
      index: true,
    },
    sourceFile: {
      type: String,
      trim: true,
      default: "",
    },
    relativePath: {
      type: String,
      trim: true,
      default: "",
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
      default: "ncert-chapter",
    },
    chunkIndex: {
      type: Number,
      min: 0,
      default: 0,
    },
    pageNumber: {
      type: Number,
      min: 1,
      default: 1,
    },
    chunkKey: {
      type: String,
      trim: true,
      unique: true,
      sparse: true,
    },
  },
  { timestamps: true },
);

chunkSchema.pre("validate", function syncChunkFields() {
  if (this.chapterNo != null && this.chapterNumber == null) {
    this.chapterNumber = this.chapterNo;
  } else if (this.chapterNumber != null && this.chapterNo == null) {
    this.chapterNo = this.chapterNumber;
  }

  if (this.chapter && !this.chapterTitle) {
    this.chapterTitle = this.chapter;
  } else if (this.chapterTitle && !this.chapter) {
    this.chapter = this.chapterTitle;
  }

  if (this.text && !this.content) {
    this.content = this.text;
  } else if (this.content && !this.text) {
    this.text = this.content;
  }

  const effectiveText = this.text || this.content || "";
  if (!this.wordCount && effectiveText) {
    this.wordCount = effectiveText.split(/\s+/).filter(Boolean).length;
  }
  if (!this.tokenCount && effectiveText) {
    this.tokenCount = Math.max(this.wordCount, Math.ceil(effectiveText.length / 4));
  }
});

chunkSchema.index({ subject: 1, chapterNo: 1, source: 1, chunkIndex: 1 });
chunkSchema.index({ subject: 1, chapterNumber: 1, sourceFile: 1, chunkIndex: 1 });
chunkSchema.index({ heading: "text", text: "text", content: "text", chapter: "text", chapterTitle: "text" });

const Chunk = mongoose.model("Chunk", chunkSchema);

export default Chunk;
