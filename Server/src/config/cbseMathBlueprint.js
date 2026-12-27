/**
 * Official CBSE Class X Mathematics (Standard — Code 041) Pre-Board Blueprint.
 *
 * Verified against CBSE Class X Board Examination Design (NEP 2020 circular,
 * applicable 2024-25 / 2025-26 / 2026-27):
 * - Total Marks: 80 | Total Questions: 38 | Duration: 3 Hours (180 minutes)
 * - Competency-focused / competency-based questions: minimum 50% of total marks (40/80)
 * - Internal choices: 2 in Section B, 2 in Section C, 2 in Section D,
 *   and in the 2-mark sub-part (iii) of all 3 Case Studies in Section E.
 */

import { CURRICULUM_TOPICS } from "../seed/curriculum.js";

function computeUnitTargetsFromCurriculum(topics) {
  // Multiple subtopic rows share identical chapter-level weightage; count each chapter once.
  const seenChapters = new Set();
  const targets = {};
  for (const item of topics) {
    if (seenChapters.has(item.chapterNo)) continue;
    seenChapters.add(item.chapterNo);
    targets[item.unit] = (targets[item.unit] || 0) + Number(item.weightage || 0);
  }
  return targets;
}

export const UNIT_MARKS_TARGETS = computeUnitTargetsFromCurriculum(CURRICULUM_TOPICS);

export const ALL_CHAPTER_NUMBERS = [
  ...new Set(CURRICULUM_TOPICS.map((t) => t.chapterNo)),
].sort((a, b) => a - b);

export const STANDARD_AR_OPTIONS = [
  { key: "A", text: "Both Assertion (A) and Reason (R) are true and Reason (R) is the correct explanation of Assertion (A)." },
  { key: "B", text: "Both Assertion (A) and Reason (R) are true and Reason (R) is not the correct explanation of Assertion (A)." },
  { key: "C", text: "Assertion (A) is true but Reason (R) is false." },
  { key: "D", text: "Assertion (A) is false but Reason (R) is true." },
];

export const CBSE_GENERAL_INSTRUCTIONS = [
  "This Question Paper has 5 Sections A, B, C, D, and E.",
  "All Questions are compulsory. However, an internal choice in 2 Questions of 2 marks, 2 Questions of 3 marks and 2 Questions of 5 marks has been provided. An internal choice has been provided in the 2 marks sub-part of all 3 Case Study questions in Section E.",
  "Section A has 20 Multiple Choice Questions (MCQs) carrying 1 mark each (Questions 1 to 18 are MCQs and Questions 19 & 20 are Assertion-Reason based questions).",
  "Section B has 5 Very Short Answer (VSA) type questions carrying 2 marks each.",
  "Section C has 6 Short Answer (SA) type questions carrying 3 marks each.",
  "Section D has 4 Long Answer (LA) type questions carrying 5 marks each.",
  "Section E has 3 Case Based integrated units of assessment (4 marks each) with sub-parts of the values of 1, 1 and 2 marks each respectively.",
  "Draw neat figures wherever required. Take π = 22/7 wherever required if not stated. Use of calculator is not permitted.",
];

export const CBSE_SPREAD_RULES = {
  maxPerChapterInSection: 2,
  sectionMinDistinctChapters: {
    "Section A": 10,
    "Section B": 4,
    "Section C": 4,
    "Section D": 4,
    "Section E": 3,
  },
  requiredChapters: ALL_CHAPTER_NUMBERS,
  unitMarksTargets: UNIT_MARKS_TARGETS,
  unitMarksTolerance: 2,
  // Verified against CBSE NEP 2020 circular (2024-25 through 2026-27): 50% of total marks.
  minCompetencyMarksPercent: 50,
};

export const CBSE_MATH_STANDARD_BLUEPRINT = {
  title: "CBSE Class X Mathematics (Standard) — Pre-Board Examination",
  schoolName: "KakshaAI Model Examination",
  class: "Class X",
  subject: "Mathematics (Standard)",
  subjectCode: "041",
  totalMarks: 80,
  totalQuestions: 38,
  durationMinutes: 180,
  generalInstructions: CBSE_GENERAL_INSTRUCTIONS,
  standardAssertionReasonOptions: STANDARD_AR_OPTIONS,
  spreadRules: CBSE_SPREAD_RULES,
  sections: [
    {
      name: "Section A",
      label: "Multiple Choice & Assertion-Reason Questions",
      marksFormula: "20 × 1 = 20",
      type: "mcq",
      allowedTypes: ["mcq", "assertion_reason"],
      typeCounts: { mcq: 18, assertion_reason: 2 },
      count: 20,
      marksEach: 1,
      internalChoiceCount: 0,
      minDistinctChapters: 10,
      maxPerChapter: 2,
      bloomMix: {},
      chapters: [],
    },
    {
      name: "Section B",
      label: "Very Short Answer Type Questions",
      marksFormula: "5 × 2 = 10",
      type: "vsa",
      allowedTypes: ["vsa"],
      count: 5,
      marksEach: 2,
      internalChoiceCount: 2,
      minDistinctChapters: 4,
      maxPerChapter: 2,
      bloomMix: {},
      chapters: [],
    },
    {
      name: "Section C",
      label: "Short Answer Type Questions",
      marksFormula: "6 × 3 = 18",
      type: "sa",
      allowedTypes: ["sa"],
      count: 6,
      marksEach: 3,
      internalChoiceCount: 2,
      minDistinctChapters: 4,
      maxPerChapter: 2,
      bloomMix: {},
      chapters: [],
    },
    {
      name: "Section D",
      label: "Long Answer Type Questions",
      marksFormula: "4 × 5 = 20",
      type: "la",
      allowedTypes: ["la"],
      count: 4,
      marksEach: 5,
      internalChoiceCount: 2,
      minDistinctChapters: 4,
      maxPerChapter: 2,
      bloomMix: {},
      chapters: [],
    },
    {
      name: "Section E",
      label: "Case Study Based Questions",
      marksFormula: "3 × 4 = 12",
      type: "case",
      allowedTypes: ["case"],
      count: 3,
      marksEach: 4,
      subPartMarks: [1, 1, 2],
      internalChoiceCount: 3,
      internalChoiceInSubPart: "iii",
      minDistinctChapters: 3,
      maxPerChapter: 1,
      bloomMix: {},
      chapters: [],
    },
  ],
};
