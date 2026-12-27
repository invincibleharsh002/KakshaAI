import mongoose from "mongoose";
import { connectDB } from "../src/config/db.js";
import Chunk from "../src/models/Chunk.model.js";
import Question from "../src/models/Question.model.js";
import Topic from "../src/models/Topic.model.js";

/**
 * Migration script (npm run migrate:mapping):
 * 1. Copies chapterNumber -> chapterNo on Topic, Chunk, and Question documents where missing.
 * 2. Unsets legacy chapterNumber field across all three collections.
 * 3. Backfills missing topicKey on Topic documents and derives chapterNo/unit on Questions from Topic.
 */
async function migrate() {
  await connectDB();

  const stats = {
    topicsMigrated: 0,
    chunksMigrated: 0,
    questionsMigrated: 0,
    questionsRealigned: 0,
  };

  // 1. Topics: copy chapterNumber -> chapterNo, ensure topicKey, unset chapterNumber
  const topicDocs = await Topic.collection.find({}).toArray();
  for (const doc of topicDocs) {
    const chapterNo = doc.chapterNo ?? doc.chapterNumber;
    const setOps = {};
    const unsetOps = {};

    if (chapterNo != null && doc.chapterNo == null) {
      setOps.chapterNo = Number(chapterNo);
    }
    if (!doc.topicKey && chapterNo != null) {
      const slug = String(doc.topic || "topic")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 40);
      setOps.topicKey = `ch${String(chapterNo).padStart(2, "0")}.${slug || String(doc._id).slice(-6)}`;
    }
    if ("chapterNumber" in doc) {
      unsetOps.chapterNumber = "";
    }

    if (Object.keys(setOps).length > 0 || Object.keys(unsetOps).length > 0) {
      const update = {};
      if (Object.keys(setOps).length > 0) update.$set = setOps;
      if (Object.keys(unsetOps).length > 0) update.$unset = unsetOps;
      await Topic.collection.updateOne({ _id: doc._id }, update);
      stats.topicsMigrated += 1;
    }
  }

  // 2. Chunks: copy chapterNumber -> chapterNo, unset chapterNumber
  const chunkDocs = await Chunk.collection
    .find({ $or: [{ chapterNumber: { $exists: true } }, { chapterNo: null }] })
    .toArray();
  for (const doc of chunkDocs) {
    const setOps = {};
    const unsetOps = {};
    if (doc.chapterNo == null && doc.chapterNumber != null) {
      setOps.chapterNo = Number(doc.chapterNumber);
    }
    if ("chapterNumber" in doc) {
      unsetOps.chapterNumber = "";
    }
    if (Object.keys(setOps).length > 0 || Object.keys(unsetOps).length > 0) {
      const update = {};
      if (Object.keys(setOps).length > 0) update.$set = setOps;
      if (Object.keys(unsetOps).length > 0) update.$unset = unsetOps;
      await Chunk.collection.updateOne({ _id: doc._id }, update);
      stats.chunksMigrated += 1;
    }
  }

  // 3. Questions: derive chapterNo & unit from referenced Topic, unset chapterNumber
  const topicMap = new Map(
    (await Topic.find({}).select("_id chapterNo unit").lean()).map((t) => [String(t._id), t]),
  );

  const questionDocs = await Question.collection.find({}).toArray();
  for (const doc of questionDocs) {
    const setOps = {};
    const unsetOps = {};
    const linkedTopic = doc.topicId ? topicMap.get(String(doc.topicId)) : null;

    if (linkedTopic) {
      if (doc.chapterNo !== linkedTopic.chapterNo) {
        setOps.chapterNo = linkedTopic.chapterNo;
        stats.questionsRealigned += 1;
      }
      if (doc.unit !== linkedTopic.unit) {
        setOps.unit = linkedTopic.unit;
      }
    } else if (doc.chapterNo == null && doc.chapterNumber != null) {
      setOps.chapterNo = Number(doc.chapterNumber);
    }

    if ("chapterNumber" in doc) {
      unsetOps.chapterNumber = "";
    }

    if (Object.keys(setOps).length > 0 || Object.keys(unsetOps).length > 0) {
      const update = {};
      if (Object.keys(setOps).length > 0) update.$set = setOps;
      if (Object.keys(unsetOps).length > 0) update.$unset = unsetOps;
      await Question.collection.updateOne({ _id: doc._id }, update);
      stats.questionsMigrated += 1;
    }
  }

  console.info("=== Mapping Migration Complete ===");
  console.info(`  Topics migrated:     ${stats.topicsMigrated}`);
  console.info(`  Chunks migrated:     ${stats.chunksMigrated}`);
  console.info(`  Questions migrated:  ${stats.questionsMigrated}`);
  console.info(`  Questions realigned: ${stats.questionsRealigned}`);
}

migrate()
  .catch((error) => {
    console.error("Migration failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });
