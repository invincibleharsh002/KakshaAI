import mongoose from "mongoose";
import { z } from "zod";
import {
  QUESTION_DIFFICULTIES,
  QUESTION_SOURCES,
  QUESTION_STATUSES,
  QUESTION_TYPES,
} from "../models/Question.model.js";
import { BLOOM_LEVELS } from "../models/Topic.model.js";

const objectIdString = z
  .string()
  .trim()
  .refine((value) => mongoose.Types.ObjectId.isValid(value), {
    message: "Must be a valid MongoDB ObjectId.",
  });

export const listQuestionsQuerySchema = z.object({
  topicId: objectIdString.optional(),
  type: z.enum(QUESTION_TYPES).optional(),
  status: z.enum(QUESTION_STATUSES).optional(),
});

export const createQuestionSchema = z
  .object({
    topicId: objectIdString,
    type: z.enum(QUESTION_TYPES),
    text: z.string().trim().min(5).max(4000),
    caseStudy: z.string().trim().max(4000).optional(),
    options: z.array(z.string().trim().min(1).max(600)).max(6).optional().default([]),
    answer: z.string().trim().min(1).max(3000),
    explanation: z.string().trim().max(3000).optional().default(""),
    marks: z.coerce.number().int().min(1).max(20),
    bloomLevel: z.enum(BLOOM_LEVELS),
    competencyTag: z.string().trim().min(2).max(120).default("Conceptual Understanding"),
    difficulty: z.enum(QUESTION_DIFFICULTIES).default("medium"),
    status: z.enum(QUESTION_STATUSES).optional().default("draft"),
    source: z.enum(QUESTION_SOURCES).optional().default("teacher"),
  })
  .superRefine((data, ctx) => {
    if ((data.type === "mcq" || data.type === "assertion_reason") && data.options.length < 2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["options"],
        message: "MCQ and assertion_reason questions require at least 2 options.",
      });
    }
  });

const bloomMixSchema = z
  .partialRecord(z.enum(BLOOM_LEVELS), z.coerce.number().int().min(0).max(100))
  .optional();

export const preboardSectionSchema = z.object({
  name: z.string().trim().min(1).max(80),
  type: z.enum(QUESTION_TYPES),
  allowedTypes: z.array(z.enum(QUESTION_TYPES)).min(1).max(6).optional(),
  count: z.coerce.number().int().min(1).max(100),
  marksEach: z.coerce.number().int().min(1).max(20),
  bloomMix: bloomMixSchema,
  chapters: z.array(z.coerce.number().int().min(1).max(30)).max(20).optional(),
});

export const preboardBlueprintSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3)
    .max(180)
    .default("CBSE Class X Mathematics (Standard) — Pre-Board Examination"),
  class: z.string().trim().min(1).max(40).default("Class X"),
  subject: z.string().trim().min(1).max(80).default("Mathematics (Standard)"),
  sections: z.array(preboardSectionSchema).min(1).max(10),
});

export function validateObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

export function formatZodError(error) {
  return error.issues
    .map((issue) => `${issue.path.join(".") || "input"}: ${issue.message}`)
    .join("; ");
}
