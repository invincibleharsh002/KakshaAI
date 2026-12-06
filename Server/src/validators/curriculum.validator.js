import mongoose from "mongoose";
import { z } from "zod";
import { COMPETENCY_TAGS } from "../constants/ncertCatalog.js";

const topicBaseFields = {
  board: z.string().trim().min(1).max(40),
  classLevel: z.string().trim().min(1).max(40),
  subject: z.string().trim().min(1).max(80),
  chapterNumber: z.coerce.number().int().min(1).max(40),
  chapter: z.string().trim().min(2, "Chapter title is required").max(160),
  topic: z.string().trim().min(2, "Topic name is required").max(180),
  learningOutcome: z
    .string()
    .trim()
    .min(5, "Learning outcome must be at least 5 characters")
    .max(500),
  competencyTag: z.string().trim().min(2).max(80),
  weightage: z.coerce
    .number()
    .min(1, "Weightage must be at least 1%")
    .max(100, "Weightage cannot exceed 100%"),
  ncertSourceFile: z.string().trim().max(120),
};

export const topicCreateSchema = z.object({
  ...topicBaseFields,
  board: topicBaseFields.board.default("CBSE"),
  classLevel: topicBaseFields.classLevel.default("Class 10"),
  subject: topicBaseFields.subject.default("Mathematics"),
  competencyTag: topicBaseFields.competencyTag.default(COMPETENCY_TAGS[0]),
  ncertSourceFile: topicBaseFields.ncertSourceFile.optional().default(""),
});

export const topicUpdateSchema = z
  .object(topicBaseFields)
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one field must be provided to update a topic.",
  });

export const seedTopicsSchema = z.object({
  chapterNumber: z.coerce.number().int().min(1).max(40).optional(),
  all: z.boolean().optional().default(false),
});

export const ingestCorpusSchema = z
  .object({
    relativePath: z.string().trim().min(1).optional(),
    all: z.boolean().optional().default(false),
  })
  .refine((value) => Boolean(value.relativePath || value.all), {
    message: "Provide either relativePath or all: true.",
  });

export function validateObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

export function formatZodError(error) {
  return error.issues
    .map((issue) => `${issue.path.join(".") || "input"}: ${issue.message}`)
    .join("; ");
}
