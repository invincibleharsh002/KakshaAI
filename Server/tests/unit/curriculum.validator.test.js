import assert from "node:assert/strict";
import test from "node:test";
import {
  ingestCorpusSchema,
  topicCreateSchema,
  topicUpdateSchema,
  validateObjectId,
} from "../../src/validators/curriculum.validator.js";

test("topicCreateSchema validates complete topic payload and rejects bad weightage", () => {
  const valid = topicCreateSchema.safeParse({
    chapterNumber: 4,
    chapter: "Quadratic Equations",
    topic: "Nature of Roots",
    learningOutcome: "Classify roots using the discriminant b^2 - 4ac.",
    competencyTag: "Conceptual Understanding",
    weightage: 25,
  });
  assert.equal(valid.success, true);

  const invalid = topicCreateSchema.safeParse({
    chapterNumber: 4,
    chapter: "Quadratic Equations",
    topic: "A",
    learningOutcome: "Hi",
    weightage: 140,
  });
  assert.equal(invalid.success, false);
});

test("topicUpdateSchema requires at least one field", () => {
  assert.equal(topicUpdateSchema.safeParse({}).success, false);
  assert.equal(topicUpdateSchema.safeParse({ weightage: 30 }).success, true);
});

test("ingestCorpusSchema requires relativePath or all:true", () => {
  assert.equal(ingestCorpusSchema.safeParse({}).success, false);
  assert.equal(ingestCorpusSchema.safeParse({ all: true }).success, true);
});

test("validateObjectId checks 24-hex Mongo ObjectIds", () => {
  assert.equal(validateObjectId("507f1f77bcf86cd799439011"), true);
  assert.equal(validateObjectId("not-an-id"), false);
});
