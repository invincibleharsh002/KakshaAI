import assert from "node:assert/strict";
import test from "node:test";
import {
  CBSE_MATH_STANDARD_BLUEPRINT,
  CBSE_SPREAD_RULES,
  UNIT_MARKS_TARGETS,
} from "../../src/config/cbseMathBlueprint.js";
import { DEFAULT_PREBOARD_BLUEPRINT } from "../../src/constants/defaultPreboardBlueprint.js";
import { CURRICULUM_TOPICS, SEED_QUESTIONS } from "../../src/seed/curriculum.js";
import { assemblePreboardFromPool } from "../../src/services/assessment/preboard.service.js";
import {
  createQuestionSchema,
  preboardBlueprintSchema,
} from "../../src/validators/preboard.validator.js";
import { validateQuestionQuality } from "../../src/validators/questionQuality.validator.js";

test("CBSE_MATH_STANDARD_BLUEPRINT matches official 80-mark 38-question pattern and unit targets", () => {
  const parsed = preboardBlueprintSchema.safeParse(DEFAULT_PREBOARD_BLUEPRINT);
  assert.equal(parsed.success, true);

  const totalMarks = CBSE_MATH_STANDARD_BLUEPRINT.sections.reduce(
    (sum, s) => sum + s.count * s.marksEach,
    0,
  );
  const totalQuestions = CBSE_MATH_STANDARD_BLUEPRINT.sections.reduce(
    (sum, s) => sum + s.count,
    0,
  );
  assert.equal(totalMarks, 80);
  assert.equal(totalQuestions, 38);
  assert.equal(CBSE_MATH_STANDARD_BLUEPRINT.sections.length, 5);
  assert.equal(CBSE_SPREAD_RULES.minCompetencyMarksPercent, 50);

  const unitSum = Object.values(UNIT_MARKS_TARGETS).reduce((a, b) => a + b, 0);
  assert.equal(unitSum, 80);
});

test("curriculum seed covers all 14 chapters with 3-6 subtopics each and every upgraded seed question passes quality gate", () => {
  const uniqueChapters = [...new Set(CURRICULUM_TOPICS.map((t) => t.chapterNo))];
  assert.equal(uniqueChapters.length, 14);
  for (const chNo of uniqueChapters) {
    const subtopics = CURRICULUM_TOPICS.filter((t) => t.chapterNo === chNo);
    assert.ok(
      subtopics.length >= 3 && subtopics.length <= 6,
      `Expected 3-6 subtopics for chapter ${chNo}, got ${subtopics.length}`,
    );
    const count = SEED_QUESTIONS.filter((q) => q.chapterNo === chNo).length;
    assert.ok(
      count >= 2 && count <= 3,
      `Expected 2-3 seed questions for chapter ${chNo}, got ${count}`,
    );
  }
  for (const q of SEED_QUESTIONS) {
    const res = validateQuestionQuality(q);
    assert.equal(
      res.valid,
      true,
      `Seed question Ch.${q.chapterNo} (${q.type}) failed quality gate: ${res.errors.join("; ")}`,
    );
  }
});

test("validateQuestionQuality rejects placeholder phrases and malformed MCQ/AR/case items", () => {
  const placeholder = validateQuestionQuality({
    type: "vsa",
    stem: "Solve a structured problem patterned on CBSE 2025. Focus: quadratic roots.",
    answerKey: "4",
  });
  assert.equal(placeholder.valid, false);
  assert.ok(placeholder.errors.length >= 3);

  const badMcq = validateQuestionQuality({
    type: "mcq",
    stem: "Find $2+2$.",
    options: [
      { key: "A", text: "3" },
      { key: "B", text: "4" },
    ],
    answerKey: "E",
  });
  assert.equal(badMcq.valid, false);

  const badAr = validateQuestionQuality({
    type: "assertion_reason",
    assertion: "Only assertion given",
    reason: "",
    answerKey: "A",
  });
  assert.equal(badAr.valid, false);

  const badCase = validateQuestionQuality({
    type: "case",
    caseStudy: {
      passage: "A valid passage of sufficient length for testing.",
      subParts: [
        { label: "i", text: "Part 1", marks: 2, answerKey: "1" },
        { label: "ii", text: "Part 2", marks: 2, answerKey: "2" },
      ],
    },
  });
  assert.equal(badCase.valid, false);
});

test("assemblePreboardFromPool picks unique quality-passing approved questions and reports exact shortfalls", () => {
  const pool = [
    {
      _id: "q1",
      type: "mcq",
      stem: "What is $\\text{HCF}(12, 18)$?",
      options: [
        { key: "A", text: "2" },
        { key: "B", text: "3" },
        { key: "C", text: "6" },
        { key: "D", text: "12" },
      ],
      answerKey: "C",
      marks: 1,
      bloomLevel: "Remember",
      competencyBased: false,
      status: "approved",
      chapterNo: 1,
      unit: "Number Systems",
      topicId: { _id: "t1", chapterNo: 1, chapter: "Real Numbers", unit: "Number Systems" },
    },
    {
      _id: "q2",
      type: "assertion_reason",
      assertion: "$x^2 - 4 = 0$ has real roots.",
      reason: "Discriminant $D = 16 > 0$.",
      answerKey: "A",
      marks: 1,
      bloomLevel: "Understand",
      competencyBased: true,
      status: "approved",
      chapterNo: 4,
      unit: "Algebra",
      topicId: { _id: "t4", chapterNo: 4, chapter: "Quadratic Equations", unit: "Algebra" },
    },
    {
      _id: "q3",
      type: "mcq",
      stem: "Draft should be ignored",
      options: [
        { key: "A", text: "1" },
        { key: "B", text: "2" },
        { key: "C", text: "3" },
        { key: "D", text: "4" },
      ],
      answerKey: "A",
      marks: 1,
      bloomLevel: "Apply",
      status: "draft",
      chapterNo: 2,
      unit: "Algebra",
      topicId: { _id: "t2", chapterNo: 2, chapter: "Polynomials", unit: "Algebra" },
    },
    {
      _id: "q4",
      type: "mcq",
      stem: "Based on topic, select the correct option.",
      options: [
        { key: "A", text: "1" },
        { key: "B", text: "2" },
        { key: "C", text: "3" },
        { key: "D", text: "4" },
      ],
      answerKey: "A",
      marks: 1,
      bloomLevel: "Remember",
      status: "approved",
      chapterNo: 3,
      unit: "Algebra",
      topicId: { _id: "t3", chapterNo: 3, chapter: "Linear Equations", unit: "Algebra" },
    },
  ];

  const result = assemblePreboardFromPool(
    {
      title: "Mini Preboard",
      class: "Class X",
      subject: "Mathematics (Standard)",
      enforceSpreadRules: false,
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

test("createQuestionSchema enforces 4 structured MCQ options and 1+1+2 case study sub-parts", () => {
  const badMcq = createQuestionSchema.safeParse({
    topicId: "507f1f77bcf86cd799439011",
    type: "mcq",
    stem: "What is $2+2$?",
    options: [{ key: "A", text: "4" }],
    answerKey: "A",
    marks: 1,
    bloomLevel: "Remember",
  });
  assert.equal(badMcq.success, false);

  const validCase = createQuestionSchema.safeParse({
    topicId: "507f1f77bcf86cd799439011",
    type: "case",
    caseStudy: {
      passage: "A cylindrical water tank has base radius $r = 7\\text{ m}$ and height $h = 10\\text{ m}$.",
      subParts: [
        { label: "i", text: "Find the base area.", marks: 1, answerKey: "$154\\text{ m}^2$" },
        { label: "ii", text: "Find the curved surface area.", marks: 1, answerKey: "$440\\text{ m}^2$" },
        {
          label: "iii",
          text: "Find the total capacity in $\\text{m}^3$.",
          marks: 2,
          answerKey: "$1540\\text{ m}^3$",
          alternative: {
            text: "Find the total outer surface area including top and base.",
            answerKey: "$748\\text{ m}^2$",
          },
        },
      ],
    },
    marks: 4,
    bloomLevel: "Apply",
    competencyBased: true,
  });
  assert.equal(validCase.success, true);
});
