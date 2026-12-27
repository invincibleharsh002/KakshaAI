import test from "node:test";
import assert from "node:assert/strict";
import {
  A4_HEIGHT_MM,
  A4_WIDTH_MM,
  BUBBLE_DIAMETER_MM,
  FIDUCIAL_SIZE_MM,
  OMR_LAYOUT_VERSION,
  ROW_PITCH_MM,
  buildOmrLayout,
} from "../../src/omr/layout.js";
import {
  buildOmrSetMappings,
  generateAnswerKeyPdfBuffer,
  generateOmrPdfBuffer,
} from "../../src/omr/omrGenerator.service.js";
import {
  buildClassResultsCsv,
  hashStudentId,
  scoreOmrSheet,
} from "../../src/omr/omrScoring.service.js";
import { readOmrFromGrayscale } from "../../../shared/omrReaderCore.js";

test("buildOmrLayout produces A4 geometry with 4x10mm fiducials, 4.5mm bubbles, 7mm pitch, up to 3 columns", () => {
  const layout = buildOmrLayout({
    questionCount: 60,
    optionsPerQuestion: 4,
    rollDigits: 6,
    setCodes: ["A", "B", "C", "D"],
  });

  assert.equal(layout.layoutVersion, OMR_LAYOUT_VERSION);
  assert.equal(layout.page.widthMm, A4_WIDTH_MM);
  assert.equal(layout.page.heightMm, A4_HEIGHT_MM);
  assert.equal(layout.fiducials.sizeMm, FIDUCIAL_SIZE_MM);
  assert.equal(layout.config.bubbleDiameterMm, BUBBLE_DIAMETER_MM);
  assert.equal(layout.config.rowPitchMm, ROW_PITCH_MM);
  assert.equal(layout.rollRegion.columns.length, 6);
  assert.equal(layout.rollRegion.columns[0].bubbles.length, 10);
  assert.equal(layout.setRegion.bubbles.length, 4);
  assert.equal(layout.answerRegion.columnCount, 3);
  assert.equal(layout.answerRegion.questions.length, 60);
  assert.equal(layout.answerRegion.questions[0].bubbles.length, 4);
});

test("buildOmrSetMappings preserves Set A, shuffles MCQ options for Sets B-D, and keeps Assertion-Reason fixed", () => {
  const questions = [
    { _id: "q1", type: "mcq", answerKey: "B", marks: 1, chapterNo: 1 },
    { _id: "q2", type: "mcq", answerKey: "C", marks: 1, chapterNo: 4 },
    { _id: "q3", type: "assertion_reason", answerKey: "A", marks: 1, chapterNo: 6 },
  ];

  const sets = buildOmrSetMappings("assessment-123", questions, ["A", "B", "C", "D"]);
  assert.deepEqual(sets.A.items[0].optionPermutation, ["A", "B", "C", "D"]);
  assert.equal(sets.A.items[0].answerKey, "B");

  // Assertion-Reason stays fixed across all sets
  for (const code of ["A", "B", "C", "D"]) {
    assert.deepEqual(sets[code].items[2].optionPermutation, ["A", "B", "C", "D"]);
    assert.equal(sets[code].items[2].answerKey, "A");
  }

  // Mapped answer key in shuffled sets points back to the original answer
  for (const code of ["B", "C", "D"]) {
    const item = sets[code].items[0];
    const letterIdx = ["A", "B", "C", "D"].indexOf(item.answerKey);
    assert.equal(item.optionPermutation[letterIdx], "B");
  }
});

test("buildOmrLayout supports custom question counts and option types (ABCDE, TF, 1234)", () => {
  const tfLayout = buildOmrLayout({ questionCount: 15, optionType: "TF", rollDigits: 5 });
  assert.equal(tfLayout.config.questionCount, 15);
  assert.deepEqual(tfLayout.config.optionLabels, ["T", "F"]);
  assert.equal(tfLayout.answerRegion.questions[0].bubbles.length, 2);

  const fiveOptLayout = buildOmrLayout({ questionCount: 45, optionType: "ABCDE" });
  assert.equal(fiveOptLayout.config.questionCount, 45);
  assert.deepEqual(fiveOptLayout.config.optionLabels, ["A", "B", "C", "D", "E"]);
  assert.equal(fiveOptLayout.answerRegion.questions[0].bubbles.length, 5);
});

test("generateOmrPdfBuffer and generateAnswerKeyPdfBuffer emit valid PDF buffers", async () => {
  const layout = buildOmrLayout({ questionCount: 10, optionType: "ABCD" });
  const omrBuf = await generateOmrPdfBuffer({
    assessmentId: "65f000000000000000000001",
    title: "Unit Test 1",
    schoolName: "KakshaAI Demo School",
    subjectName: "Mathematics (Standard)",
    classSection: "Class X - A",
    assessmentNumber: "UT-01",
    totalMarks: 20,
    examDate: "2026-12-27",
    layout,
    setCode: "A",
  });
  assert.ok(Buffer.isBuffer(omrBuf));
  assert.equal(omrBuf.subarray(0, 5).toString("utf8"), "%PDF-");

  const sets = buildOmrSetMappings(
    "65f000000000000000000001",
    [{ _id: "q1", type: "mcq", answerKey: "D", marks: 1, chapterNo: 2 }],
    ["A", "B"],
  );
  const keyBuf = await generateAnswerKeyPdfBuffer({
    title: "Unit Test 1",
    setCode: "A",
    keyItems: sets.A.items,
  });
  assert.ok(Buffer.isBuffer(keyBuf));
  assert.equal(keyBuf.subarray(0, 5).toString("utf8"), "%PDF-");
});

test("scoreOmrSheet handles correct, incorrect, negative marking, blanks, multiple marks, and pseudonymous studentId", () => {
  const keyItems = [
    { questionNumber: 1, answerKey: "A", marks: 1, chapterNo: 1 },
    { questionNumber: 2, answerKey: "B", marks: 1, chapterNo: 2 },
    { questionNumber: 3, answerKey: "C", marks: 1, chapterNo: 3 },
    { questionNumber: 4, answerKey: "D", marks: 1, chapterNo: 4 },
  ];

  const scored = scoreOmrSheet(
    {
      rollNumber: "104215",
      setCode: "A",
      answers: [
        { questionNumber: 1, marked: "A", status: "marked", confidence: 0.95 },
        { questionNumber: 2, marked: "D", status: "marked", confidence: 0.9 },
        { questionNumber: 3, marked: "", status: "blank", confidence: 0.99 },
        { questionNumber: 4, marked: "AD", status: "multiple", confidence: 0.2 },
      ],
    },
    keyItems,
    { negativeMarking: 0.25, blankCountsAsZero: true, classSalt: "10A-2026" },
  );

  assert.equal(scored.studentId, hashStudentId("104215", "10A-2026"));
  assert.notEqual(scored.studentId, "104215");
  assert.equal(scored.correctCount, 1);
  assert.equal(scored.incorrectCount, 1);
  assert.equal(scored.blankCount, 1);
  assert.equal(scored.multipleCount, 1);
  // 1.0 (correct) - 0.25 (incorrect) + 0 (blank) - 0.25 (multiple) = 0.5
  assert.equal(scored.totalScore, 0.5);
  assert.equal(scored.maxScore, 4);
});

test("buildClassResultsCsv neutralizes CSV formula injection characters", () => {
  const csv = buildClassResultsCsv(
    [
      {
        studentId: "=CMD|'/C calc'!A0",
        setCode: "A",
        totalScore: 10,
        maxScore: 10,
        correctCount: 10,
        incorrectCount: 0,
        blankCount: 0,
        multipleCount: 0,
        flags: ["+HYPERLINK(\"http://evil\")"],
        items: [{ questionNumber: 1, marked: "A", status: "correct" }],
      },
    ],
    1,
  );
  assert.ok(csv.includes("'=CMD|'/C calc'!A0"));
  assert.ok(csv.includes("\"'"));
});

test("readOmrFromGrayscale decodes a clean synthetic OMR sheet", () => {
  const layout = buildOmrLayout({ questionCount: 5, rollDigits: 4, setCodes: ["A", "B"] });
  const pxPerMm = 4;
  const w = Math.round(layout.page.widthMm * pxPerMm);
  const h = Math.round(layout.page.heightMm * pxPerMm);
  const gray = new Uint8Array(w * h);
  gray.fill(250);

  const fillRect = (x0, y0, rw, rh) => {
    for (let y = Math.floor(y0); y <= Math.ceil(y0 + rh); y += 1) {
      for (let x = Math.floor(x0); x <= Math.ceil(x0 + rw); x += 1) {
        if (x >= 0 && x < w && y >= 0 && y < h) gray[y * w + x] = 10;
      }
    }
  };
  const fillCircle = (cx, cy, r) => {
    const r2 = r * r;
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y += 1) {
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x += 1) {
        if ((x - cx) ** 2 + (y - cy) ** 2 <= r2 && x >= 0 && x < w && y >= 0 && y < h) {
          gray[y * w + x] = 25;
        }
      }
    }
  };

  for (const c of [
    layout.fiducials.topLeft,
    layout.fiducials.topRight,
    layout.fiducials.bottomLeft,
    layout.fiducials.bottomRight,
  ]) {
    fillRect(c.x * pxPerMm, c.y * pxPerMm, c.width * pxPerMm, c.height * pxPerMm);
  }

  // Roll "2026"
  const digits = [2, 0, 2, 6];
  layout.rollRegion.columns.forEach((col, i) => {
    const b = col.bubbles[digits[i]];
    fillCircle(b.cx * pxPerMm, b.cy * pxPerMm, b.r * pxPerMm * 0.9);
  });

  // Set "B"
  const setB = layout.setRegion.bubbles.find((b) => b.code === "B");
  fillCircle(setB.cx * pxPerMm, setB.cy * pxPerMm, setB.r * pxPerMm * 0.9);

  // Answers: A, B, C, D, blank
  const expected = ["A", "B", "C", "D", ""];
  layout.answerRegion.questions.forEach((q, idx) => {
    const key = expected[idx];
    if (!key) return;
    const b = q.bubbles.find((item) => item.key === key);
    fillCircle(b.cx * pxPerMm, b.cy * pxPerMm, b.r * pxPerMm * 0.9);
  });

  const res = readOmrFromGrayscale(gray, w, h, layout, pxPerMm);
  assert.equal(res.ok, true);
  assert.equal(res.rollNumber, "2026");
  assert.equal(res.setCode, "B");
  assert.deepEqual(
    res.answers.map((a) => a.marked),
    expected,
  );
  assert.equal(res.answers[4].status, "blank");
});
