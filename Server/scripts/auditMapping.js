import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import { CHAPTER_TEST_PRESETS } from "../src/config/chapterTestPresets.js";
import { connectDB } from "../src/config/db.js";
import Chunk from "../src/models/Chunk.model.js";
import Question from "../src/models/Question.model.js";
import Topic from "../src/models/Topic.model.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPORT_PATH = path.resolve(__dirname, "../reports/audit.json");

function getRequiredCountsForPreset(preset) {
  const req = {};
  for (const sec of preset.sections) {
    if (sec.typeCounts && Object.keys(sec.typeCounts).length > 0) {
      for (const [t, c] of Object.entries(sec.typeCounts)) {
        req[t] = (req[t] || 0) + Number(c);
      }
    } else {
      req[sec.type] = (req[sec.type] || 0) + Number(sec.count);
    }
  }
  return req;
}

async function runAudit() {
  await connectDB();

  const [topics, chunks, questions] = await Promise.all([
    Topic.find({}).sort({ chapterNo: 1, topicKey: 1 }).lean(),
    Chunk.find({}).select("_id topicId topicKey chapterNo heading sourceFile").lean(),
    Question.find({}).select("_id topicId chapterNo unit type status marks stem").lean(),
  ]);

  const topicById = new Map(topics.map((t) => [String(t._id), t]));
  const chunkCountByTopicId = new Map();
  const chunksWithoutTopicId = [];

  for (const ch of chunks) {
    if (!ch.topicId) {
      chunksWithoutTopicId.push({
        id: String(ch._id),
        chapterNo: ch.chapterNo ?? null,
        heading: ch.heading || "",
        sourceFile: ch.sourceFile || "",
      });
    } else {
      const k = String(ch.topicId);
      chunkCountByTopicId.set(k, (chunkCountByTopicId.get(k) || 0) + 1);
    }
  }

  const topicsWithoutChunks = topics
    .filter((t) => !chunkCountByTopicId.has(String(t._id)))
    .map((t) => ({
      id: String(t._id),
      topicKey: t.topicKey,
      chapterNo: t.chapterNo,
      chapter: t.chapter,
      topic: t.topic,
    }));

  const questionsWithChapterMismatch = [];
  const questionsByChapterTypeStatus = {};
  const approvedCountByChapterAndType = {};

  for (const q of questions) {
    const chNo = q.chapterNo ?? 0;
    if (!questionsByChapterTypeStatus[chNo]) questionsByChapterTypeStatus[chNo] = {};
    if (!questionsByChapterTypeStatus[chNo][q.type]) questionsByChapterTypeStatus[chNo][q.type] = {};
    questionsByChapterTypeStatus[chNo][q.type][q.status] =
      (questionsByChapterTypeStatus[chNo][q.type][q.status] || 0) + 1;

    if (q.status === "approved") {
      if (!approvedCountByChapterAndType[chNo]) approvedCountByChapterAndType[chNo] = {};
      approvedCountByChapterAndType[chNo][q.type] =
        (approvedCountByChapterAndType[chNo][q.type] || 0) + 1;
    }

    const linkedTopic = q.topicId ? topicById.get(String(q.topicId)) : null;
    if (!linkedTopic || Number(linkedTopic.chapterNo) !== Number(q.chapterNo)) {
      questionsWithChapterMismatch.push({
        id: String(q._id),
        questionChapterNo: q.chapterNo ?? null,
        topicId: q.topicId ? String(q.topicId) : null,
        topicChapterNo: linkedTopic?.chapterNo ?? null,
        type: q.type,
        status: q.status,
      });
    }
  }

  // Evaluate chapters whose approved bank is too small for each preset
  const allChapters = [...new Set(topics.map((t) => t.chapterNo))].sort((a, b) => a - b);
  const chaptersTooSmallForPreset = {};

  for (const [presetKey, preset] of Object.entries(CHAPTER_TEST_PRESETS)) {
    const required = getRequiredCountsForPreset(preset);
    if (presetKey === "full-syllabus") {
      const totalApprovedByType = {};
      for (const chMap of Object.values(approvedCountByChapterAndType)) {
        for (const [t, c] of Object.entries(chMap)) {
          totalApprovedByType[t] = (totalApprovedByType[t] || 0) + c;
        }
      }
      const missing = {};
      for (const [t, needed] of Object.entries(required)) {
        const have = totalApprovedByType[t] || 0;
        if (have < needed) missing[t] = needed - have;
      }
      chaptersTooSmallForPreset[presetKey] =
        Object.keys(missing).length > 0 ? [{ scope: "all-14-chapters", missing }] : [];
      continue;
    }

    const smallChapters = [];
    for (const chNo of allChapters) {
      const chApproved = approvedCountByChapterAndType[chNo] || {};
      const missing = {};
      for (const [t, needed] of Object.entries(required)) {
        const have = chApproved[t] || 0;
        if (have < needed) missing[t] = needed - have;
      }
      if (Object.keys(missing).length > 0) {
        smallChapters.push({ chapterNo: chNo, missing });
      }
    }
    chaptersTooSmallForPreset[presetKey] = smallChapters;
  }

  const report = {
    generatedAt: new Date().toISOString(),
    totals: {
      topics: topics.length,
      chunks: chunks.length,
      questions: questions.length,
      topicsWithoutChunks: topicsWithoutChunks.length,
      chunksWithoutTopicId: chunksWithoutTopicId.length,
      questionsWithChapterMismatch: questionsWithChapterMismatch.length,
    },
    topicsWithoutChunks,
    chunksWithoutTopicId,
    questionsWithChapterMismatch,
    questionsByChapterTypeStatus,
    chaptersTooSmallForPreset,
  };

  await fs.mkdir(path.dirname(REPORT_PATH), { recursive: true });
  await fs.writeFile(REPORT_PATH, JSON.stringify(report, null, 2), "utf8");

  console.info("=== Mapping Audit Report ===");
  console.info(`  Topics: ${report.totals.topics} (${report.totals.topicsWithoutChunks} without chunks)`);
  console.info(`  Chunks: ${report.totals.chunks} (${report.totals.chunksWithoutTopicId} without topicId)`);
  console.info(`  Questions: ${report.totals.questions} (${report.totals.questionsWithChapterMismatch} chapter mismatches)`);
  for (const [presetKey, list] of Object.entries(chaptersTooSmallForPreset)) {
    console.info(`  Preset "${presetKey}": ${list.length} chapter/scope shortfall(s)`);
  }
  console.info(`  Written to: ${REPORT_PATH}`);
}

runAudit()
  .catch((error) => {
    console.error("Audit failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });
