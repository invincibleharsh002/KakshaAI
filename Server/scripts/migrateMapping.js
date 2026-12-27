import mongoose from "mongoose";
import { connectDB } from "../src/config/db.js";
import { matchChunkToTopic } from "../src/ingest/ingest.js";
import Chunk from "../src/models/Chunk.model.js";
import Question from "../src/models/Question.model.js";
import Topic from "../src/models/Topic.model.js";
import { CURRICULUM_TOPICS } from "../src/seed/curriculum.js";

function tokenize(text) {
  return String(text || "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(
      (w) =>
        w.length >= 4 &&
        !["chapter", "section", "class", "maths", "using", "their", "given", "find", "that", "with", "from"].includes(w),
    );
}

function pickBestTopicForChunk(chunk, chapterTopics) {
  if (!chapterTopics || chapterTopics.length === 0) return null;

  // 1. Heading keyword match via shared matcher
  const headingMatch = matchChunkToTopic(chunk, [], chapterTopics, []);
  if (headingMatch.topic && headingMatch.method === "heading_keyword") {
    return headingMatch.topic;
  }

  // 2. Content + heading keyword overlap against topic title, learningOutcome, keyConcepts
  const chunkText = `${chunk.heading || ""} ${chunk.text || ""}`.toLowerCase();
  const chunkTokens = new Set(tokenize(chunkText));
  let best = null;
  let bestScore = 0;

  for (const t of chapterTopics) {
    const bag = tokenize(
      `${t.topic || ""} ${t.learningOutcome || ""} ${(t.keyConcepts || []).join(" ")} ${(t.topicKey || "").replace(/^ch\d+\./i, "")}`,
    );
    const uniqueBag = new Set(bag);
    let score = 0;
    for (const kw of uniqueBag) {
      if (chunkTokens.has(kw)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      best = t;
    }
  }

  // 3. Fallback to first canonical subtopic in the same chapter
  return best || chapterTopics[0];
}

/**
 * Migration script (npm run migrate:mapping):
 * 1. Copies chapterNumber -> chapterNo on Topic, Chunk, and Question documents where missing.
 * 2. Removes legacy non-canonical Topic rows (after remapping any referenced questions/chunks).
 * 3. Backfills topicId & topicKey on all Chunk documents within their chapter.
 * 4. Derives chapterNo & unit on Questions from their canonical Topic.
 */
async function migrate() {
  await connectDB();

  const stats = {
    topicsMigrated: 0,
    legacyTopicsRemoved: 0,
    chunksMigrated: 0,
    chunksTopicBackfilled: 0,
    questionsMigrated: 0,
    questionsRealigned: 0,
  };

  // 1. Topics: copy chapterNumber -> chapterNo, unset chapterNumber
  const topicDocs = await Topic.collection.find({}).toArray();
  for (const doc of topicDocs) {
    const chapterNo = doc.chapterNo ?? doc.chapterNumber;
    const setOps = {};
    const unsetOps = {};

    if (chapterNo != null && doc.chapterNo == null) {
      setOps.chapterNo = Number(chapterNo);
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

  // Build map of canonical curriculum topics by chapterNo
  const canonicalKeys = new Set(CURRICULUM_TOPICS.map((t) => t.topicKey));
  const allTopics = await Topic.find({}).lean();
  const canonicalTopics = allTopics.filter((t) => canonicalKeys.has(t.topicKey));
  const legacyTopics = allTopics.filter((t) => !canonicalKeys.has(t.topicKey));

  const canonicalByChapter = new Map();
  for (const t of canonicalTopics) {
    const ch = Number(t.chapterNo);
    if (!canonicalByChapter.has(ch)) canonicalByChapter.set(ch, []);
    canonicalByChapter.get(ch).push(t);
  }
  const canonicalIdSet = new Set(canonicalTopics.map((t) => String(t._id)));

  // 2. Remap any questions pointing to legacy topics before deleting legacy topics
  if (legacyTopics.length > 0) {
    const legacyById = new Map(legacyTopics.map((t) => [String(t._id), t]));
    const legacyIds = legacyTopics.map((t) => t._id);

    const affectedQuestions = await Question.collection
      .find({ topicId: { $in: legacyIds } })
      .toArray();
    for (const q of affectedQuestions) {
      const oldTopic = legacyById.get(String(q.topicId));
      const ch = Number(q.chapterNo ?? oldTopic?.chapterNo);
      const candidates = canonicalByChapter.get(ch) || [];
      if (candidates.length > 0) {
        const target = candidates[0];
        await Question.collection.updateOne(
          { _id: q._id },
          { $set: { topicId: target._id, chapterNo: target.chapterNo, unit: target.unit } },
        );
        stats.questionsRealigned += 1;
      }
    }

    const delRes = await Topic.deleteMany({ _id: { $in: legacyIds } });
    stats.legacyTopicsRemoved = delRes.deletedCount || 0;
  }

  // 3. Chunks: normalize chapterNo, unset chapterNumber, and backfill topicId + topicKey
  const chunkDocs = await Chunk.collection
    .find({})
    .project({ _id: 1, chapterNo: 1, chapterNumber: 1, heading: 1, text: 1, topicId: 1, topicKey: 1 })
    .toArray();

  const bulkOps = [];
  for (const doc of chunkDocs) {
    const setOps = {};
    const unsetOps = {};
    const resolvedChapter = Number(doc.chapterNo ?? doc.chapterNumber);

    if (doc.chapterNo == null && doc.chapterNumber != null) {
      setOps.chapterNo = resolvedChapter;
      stats.chunksMigrated += 1;
    }
    if ("chapterNumber" in doc) {
      unsetOps.chapterNumber = "";
    }

    const hasValidCanonicalTopic = doc.topicId && canonicalIdSet.has(String(doc.topicId)) && doc.topicKey;
    if (!hasValidCanonicalTopic && Number.isInteger(resolvedChapter)) {
      const chapterTopics = canonicalByChapter.get(resolvedChapter) || [];
      const matched = pickBestTopicForChunk(doc, chapterTopics);
      if (matched) {
        setOps.topicId = matched._id;
        setOps.topicKey = matched.topicKey;
        stats.chunksTopicBackfilled += 1;
      }
    }

    if (Object.keys(setOps).length > 0 || Object.keys(unsetOps).length > 0) {
      const update = {};
      if (Object.keys(setOps).length > 0) update.$set = setOps;
      if (Object.keys(unsetOps).length > 0) update.$unset = unsetOps;
      bulkOps.push({ updateOne: { filter: { _id: doc._id }, update } });
    }
  }

  const batchSize = 500;
  for (let i = 0; i < bulkOps.length; i += batchSize) {
    await Chunk.collection.bulkWrite(bulkOps.slice(i, i + batchSize), { ordered: false });
  }

  // 4. Questions: derive chapterNo & unit from referenced Topic, unset chapterNumber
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
  console.info(`  Topics migrated:         ${stats.topicsMigrated}`);
  console.info(`  Legacy topics removed:   ${stats.legacyTopicsRemoved}`);
  console.info(`  Chunks migrated:         ${stats.chunksMigrated}`);
  console.info(`  Chunks topic-backfilled: ${stats.chunksTopicBackfilled}`);
  console.info(`  Questions migrated:      ${stats.questionsMigrated}`);
  console.info(`  Questions realigned:     ${stats.questionsRealigned}`);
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
