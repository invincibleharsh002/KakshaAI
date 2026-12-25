import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateBlueprintMarks,
  validateAnswerKey,
  validateBlueprint,
  validateQuestionFormat,
} from "../../src/services/papers/blueprint.service.js";
import { generateSamplePaperSchema } from "../../src/validators/paper.validator.js";

test("blueprint mark sum must equal paper total", () => {
  const valid = validateBlueprint({
    totalMarks: 80,
    sections: [
      { count: 20, marksPerQuestion: 1 },
      { count: 5, marksPerQuestion: 4 },
      { count: 2, marksPerQuestion: 5 },
      { count: 3, marksPerQuestion: 10 },
    ],
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.configuredMarks, 80);
  assert.equal(calculateBlueprintMarks(valid.sections || []), 0);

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
    totalMarks: 80,
    durationMinutes: 180,
    sections: [
      { name: "Section A", type: "MCQ", count: 20, marksPerQuestion: 1 },
      { name: "Section B", type: "Long Answer", count: 5, marksPerQuestion: 12 },
    ],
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
