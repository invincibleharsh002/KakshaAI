import mongoose from "mongoose";

const topicSchema = new mongoose.Schema(
  {
    chapter: String,
    topic: String,
    learningOutcome: String,
    competencyTag: String,
    weightage: Number,
  },
  { timestamps: true },
);

const Topic = mongoose.model("Topic", topicSchema);

export default Topic;
