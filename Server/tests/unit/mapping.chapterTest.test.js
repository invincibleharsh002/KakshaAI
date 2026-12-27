import assert from "node:assert/strict";
import test from "node:test";
import { CHAPTER_TEST_PRESETS } from "../../src/config/chapterTestPresets.js";
import {
  matchChunkToTopic,
  resolveChapterNoOrThrow,
} from "../../src/ingest/ingest.js";
import { CURRICULUM_TOPICS } from "../../src/seed/curriculum.js";
import { assembleChapterAssessmentFromPool } from "../../src/services/assessment/chapterAssessment.service.js";
import { checkChapterConsistency } from "../../src/services/llm/questionValidators.service.js";

test("CURRICULUM_TOPICS has unique topicKeys and identical chapter-level fields per chapter", () => {
  const keys = CURRICULUM_TOPICS.map((t) => t.topicKey);
  assert.equal(new Set(keys).size, keys.length, "All topicKey values must be unique");

  const byChapter = new Map();
  for (const t of CURRICULUM_TOPICS) {
    if (!byChapter.has(t.chapterNo)) {
      byChapter.set(t.chapterNo, t);
    } else {
      const ref = byChapter.get(t.chapterNo);
      assert.equal(t.chapter, ref.chapter);
      assert.equal(t.unit, ref.unit);
      assert.equal(t.weightage, ref.weightage);
    }
  }
  assert.equal(byChapter.size, 14);
});

test("resolveChapterNoOrThrow throws with filename when chapter cannot be determined", () => {
  assert.throws(
    () =>
      resolveChapterNoOrThrow(
        { filePath: "data/ncert/mystery.md", relativePath: "data/ncert/mystery.md" },
        "# Quadratic Notes\nSome text without chapter number.",
      ),
    /mystery\.md/,
  );

  assert.equal(
    resolveChapterNoOrThrow(
      { filePath: "data/ncert/chapter-07.md", relativePath: "data/ncert/chapter-07.md" },
      "No header",
    ),
    7,
  );
});

test("matchChunkToTopic uses heading keyword match first and learningOutcome embedding similarity second", () => {
  const topics = [
    { _id: "t1", topicKey: "ch04.factorisation", topic: "Solution by Factorisation", learningOutcome: "split middle term" },
    { _id: "t2", topicKey: "ch04.discriminant", topic: "Discriminant and Nature of Roots", learningOutcome: "classify roots" },
  ];

  const byKeyword = matchChunkToTopic(
    { heading: "4.4 Nature of Roots and Discriminant", text: "D = b^2 - 4ac" },
    [],
    topics,
    [],
  );
  assert.equal(byKeyword.topic._id, "t2");
  assert.equal(byKeyword.method, "heading-keyword");

  const byEmbedding = matchChunkToTopic(
    { heading: "4.1 Overview", text: "Algebraic method" },
    [1, 0],
    topics,
    [
      [0.98, 0.02],
      [0.05, 0.99],
    ],
  );
  assert.equal(byEmbedding.topic._id, "t1");
  assert.equal(byEmbedding.method, "outcome-embedding");
});

test("checkChapterConsistency rejects with chapter_mismatch when nearest chunk belongs to another chapter or is below threshold", async () => {
  const wrongChapter = await checkChapterConsistency(
    [1, 0],
    4,
    async () => ({ results: [{ chapterNo: 8, score: 0.88 }] }),
    0.55,
  );
  assert.equal(wrongChapter.passed, false);
  assert.equal(wrongChapter.code, "chapter_mismatch");

  const lowSim = await checkChapterConsistency(
    [1, 0],
    4,
    async () => ({ results: [{ chapterNo: 4, score: 0.32 }] }),
    0.55,
  );
  assert.equal(lowSim.passed, false);
  assert.equal(lowSim.code, "chapter_mismatch");

  const valid = await checkChapterConsistency(
    [1, 0],
    4,
    async () => ({ results: [{ chapterNo: 4, score: 0.81 }] }),
    0.55,
  );
  assert.equal(valid.passed, true);
});

test("assembleChapterAssessmentFromPool spreads questions evenly across topics and reports exact shortfalls", () => {
  assert.equal(CHAPTER_TEST_PRESETS["quick-quiz"].totalMarks, 10);
  assert.equal(CHAPTER_TEST_PRESETS["unit-test"].totalMarks, 25);

  const topics = [
    { _id: "t1", topicKey: "ch04.factorisation", chapterNo: 4, chapter: "Quadratic Equations", topic: "Factorisation" },
    { _id: "t2", topicKey: "ch04.discriminant", chapterNo: 4, chapter: "Quadratic Equations", topic: "Discriminant" },
  ];

  const makeMcq = (id, topic) => ({
    _id: id,
    topicId: topic,
    chapterNo: 4,
    unit: "Algebra",
    type: "mcq",
    stem: `Find the roots for item ${id} of $x^2 - 5x + 6 = 0$.`,
    options: [
      { key: "A", text: "2, 3" },
      { key: "B", text: "-2, -3" },
      { key: "C", text: "1, 6" },
      { key: "D", text: "-1, 6" },
    ],
    answerKey: "A",
    marks: 1,
    bloomLevel: "Apply",
    status: "approved",
  });

  const pool = [
    makeMcq("q1", topics[0]),
    makeMcq("q2", topics[0]),
    makeMcq("q3", topics[1]),
    makeMcq("q4", topics[1]),
  ];

  const res = assembleChapterAssessmentFromPool(
    { chapterNos: [4], presetKey: "quick-quiz" },
    pool,
    topics,
  );

  assert.equal(res.questionIds.length, 4);
  assert.equal(new Set(res.questionIds).size, 4);
  assert.equal(res.coverageReport.perTopic[0].questionCount, 2);
  assert.equal(res.coverageReport.perTopic[1].questionCount, 2);
  assert.equal(res.coverageReport.isComplete, false);
  assert.equal(res.coverageReport.shortfalls[0].missing, 6);
});
