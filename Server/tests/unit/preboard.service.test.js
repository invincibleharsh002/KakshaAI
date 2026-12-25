import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_PREBOARD_BLUEPRINT } from "../../src/constants/defaultPreboardBlueprint.js";
import { CURRICULUM_TOPICS, SEED_QUESTIONS } from "../../src/seed/curriculum.js";
import { assemblePreboardFromPool } from "../../src/services/assessment/preboard.service.js";
import {
  createQuestionSchema,
  preboardBlueprintSchema,
} from "../../src/validators/preboard.validator.js";

test("DEFAULT_PREBOARD_BLUEPRINT matches CBSE 80-mark pattern", () => {
  const parsed = preboardBlueprintSchema.safeParse(DEFAULT_PREBOARD_BLUEPRINT);
  assert.equal(parsed.success, true);

  const totalMarks = DEFAULT_PREBOARD_BLUEPRINT.sections.reduce(
    (sum, s) => sum + s.count * s.marksEach,
    0,
  );
  assert.equal(totalMarks, 80);
  assert.equal(DEFAULT_PREBOARD_BLUEPRINT.sections.length, 5);
});

test("curriculum seed covers all 14 chapters with 2-3 original questions each", () => {
  assert.equal(CURRICULUM_TOPICS.length, 14);
  for (const topic of CURRICULUM_TOPICS) {
    const count = SEED_QUESTIONS.filter((q) => q.chapterNo === topic.chapterNo).length;
    assert.ok(
      count >= 2 && count <= 3,
      `Expected 2-3 seed questions for chapter ${topic.chapterNo} (${topic.chapter}), got ${count}`,
    );
  }
});

test("assemblePreboardFromPool picks unique approved questions and reports exact shortfalls", () => {
  const pool = [
    {
      _id: "q1",
      type: "mcq",
      text: "Q1",
      marks: 1,
      bloomLevel: "Remember",
      status: "approved",
      topicId: { _id: "t1", chapterNo: 1, chapter: "Real Numbers", unit: "Number Systems" },
    },
    {
      _id: "q2",
      type: "assertion_reason",
      text: "Q2",
      marks: 1,
      bloomLevel: "Understand",
      status: "approved",
      topicId: { _id: "t4", chapterNo: 4, chapter: "Quadratic Equations", unit: "Algebra" },
    },
    {
      _id: "q3",
      type: "mcq",
      text: "Draft should be ignored",
      marks: 1,
      bloomLevel: "Apply",
      status: "draft",
      topicId: { _id: "t2", chapterNo: 2, chapter: "Polynomials", unit: "Algebra" },
    },
  ];

  const result = assemblePreboardFromPool(
    {
      title: "Mini Preboard",
      class: "Class X",
      subject: "Mathematics (Standard)",
      sections: [
        {
          name: "Section A",
          type: "mcq",
          allowedTypes: ["mcq", "assertion_reason"],
          count: 4,
          marksEach: 1,
        },
      ],
    },
    pool,
  );

  assert.equal(result.questionIds.length, 2);
  assert.equal(new Set(result.questionIds).size, 2);
  assert.equal(result.coverageReport.isComplete, false);
  assert.equal(result.coverageReport.achievedMarks, 2);
  assert.equal(result.coverageReport.missingMarks, 2);
  assert.equal(result.coverageReport.shortfalls.length, 1);
  assert.equal(result.coverageReport.shortfalls[0].missing, 2);
});

test("createQuestionSchema enforces options for mcq and accepts valid case question", () => {
  const badMcq = createQuestionSchema.safeParse({
    topicId: "507f1f77bcf86cd799439011",
    type: "mcq",
    text: "What is $2+2$?",
    options: ["4"],
    answer: "4",
    marks: 1,
    bloomLevel: "Remember",
  });
  assert.equal(badMcq.success, false);

  const validCase = createQuestionSchema.safeParse({
    topicId: "507f1f77bcf86cd799439011",
    type: "case",
    caseStudy: "A cylindrical tank has radius $r = 7\\text{ m}$.",
    text: "Find its base area.",
    answer: "$154\\text{ m}^2$",
    marks: 4,
    bloomLevel: "Apply",
  });
  assert.equal(validCase.success, true);
});
