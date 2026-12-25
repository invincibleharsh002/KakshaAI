import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateBlueprintMarks,
  validateAnswerKey,
  validateBlueprint,
  validateQuestionFormat,
} from "../../src/services/papers/blueprint.service.js";
import { listServerBoardPapers } from "../../src/services/papers/pyq.service.js";
import { generateSamplePaperSchema } from "../../src/validators/paper.validator.js";

test("blueprint mark sum must equal paper total", () => {
  const sections = [
    { count: 20, marksPerQuestion: 1 },
    { count: 5, marksPerQuestion: 2 },
    { count: 6, marksPerQuestion: 3 },
    { count: 4, marksPerQuestion: 5 },
    { count: 3, marksPerQuestion: 4 },
  ];
  assert.equal(calculateBlueprintMarks(sections), 80);

  const valid = validateBlueprint({
    totalMarks: 80,
    sections,
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.configuredMarks, 80);

  const invalid = validateBlueprint({
    totalMarks: 79,
    sections: [{ count: 20, marksPerQuestion: 1 }],
  });
  assert.equal(invalid.valid, false);
});

test("generate payload validates metadata and rejects missing subjects", () => {
  const payload = generateSamplePaperSchema.safeParse({
    subject: "Mathematics",
    examYear: 2027,
    paperStream: "Standard",
    totalMarks: 80,
    durationMinutes: 180,
    sections: [
      { name: "Section A", type: "MCQ", count: 20, marksPerQuestion: 1 },
      { name: "Section B", type: "Long Answer", count: 5, marksPerQuestion: 12 },
    ],
    serverPaperPaths: ["Class-10-maths-material/10 Maths previous year sample papers/Mathematics-PQ 2022-23.pdf"],
  });
  assert.equal(payload.success, true);

  assert.equal(
    generateSamplePaperSchema.safeParse({ subject: "History", examYear: 2027 }).success,
    false,
  );
});

test("draft format and answer-key validators catch incomplete content", () => {
  assert.equal(validateQuestionFormat([{ prompt: "Solve for x.", marks: 2 }]), true);
  assert.equal(validateQuestionFormat([{ prompt: "x", marks: 2 }]), false);
  assert.equal(
    validateAnswerKey([
      { answer: "x = 2", markingScheme: "1 mark for method and 1 for result" },
    ]),
    true,
  );
  assert.equal(
    validateAnswerKey([
      { answer: "TODO: answer", markingScheme: "TODO: rubric" },
    ]),
    false,
  );
});

test("listServerBoardPapers discovers previous-year board papers stored on server", async () => {
  const library = await listServerBoardPapers({ subject: "Mathematics" });
  assert.ok(Array.isArray(library.papers));
  assert.ok(library.totalInLibrary > 0, "Expected previous-year board papers in server library");
  assert.ok(library.availableYears.length > 0, "Expected parsed board exam years");
});
