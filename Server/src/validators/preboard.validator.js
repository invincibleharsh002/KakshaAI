import mongoose from "mongoose";
import { z } from "zod";
import {
  OPTION_KEYS,
  QUESTION_DIFFICULTIES,
  QUESTION_SOURCES,
  QUESTION_STATUSES,
  QUESTION_TYPES,
  SUBPART_LABELS,
} from "../models/Question.model.js";
import { BLOOM_LEVELS, CBSE_MATHS_UNITS } from "../models/Topic.model.js";
import { figureSpecSchema as sharedFigureSpecSchema } from "./figureSpec.validator.js";
import { validateQuestionQuality } from "./questionQuality.validator.js";

const objectIdString = z
  .string()
  .trim()
  .refine((value) => mongoose.Types.ObjectId.isValid(value), {
    message: "Must be a valid MongoDB ObjectId.",
  });

const figureSpecSchema = sharedFigureSpecSchema.optional();

const optionObjectSchema = z.object({
  key: z.enum(OPTION_KEYS),
  text: z.string().trim().min(1).max(600),
});

const markingStepSchema = z.object({
  step: z.string().trim().min(1).max(500),
  marks: z.coerce.number().min(0).max(20),
});

const caseSubPartAlternativeSchema = z
  .object({
    text: z.string().trim().min(1).max(2000),
    answerKey: z.string().trim().min(1).max(1500),
    solutionSteps: z.array(z.string().trim().min(1).max(1000)).optional().default([]),
  })
  .optional();

const caseSubPartSchema = z.object({
  label: z.enum(SUBPART_LABELS),
  text: z.string().trim().min(1).max(2000),
  marks: z.coerce.number().int().min(1).max(4),
  answerKey: z.string().trim().min(1).max(1500),
  solutionSteps: z.array(z.string().trim().min(1).max(1000)).optional().default([]),
  alternative: caseSubPartAlternativeSchema,
});

const caseStudyObjectSchema = z
  .object({
    passage: z.string().trim().min(10).max(4000),
    figureSpec: figureSpecSchema,
    subParts: z.array(caseSubPartSchema).length(3),
  })
  .optional();

const alternativeObjectSchema = z
  .object({
    stem: z.string().trim().min(5).max(4000),
    answerKey: z.string().trim().min(1).max(3000),
    solutionSteps: z.array(z.string().trim().min(1).max(1000)).optional().default([]),
    figureSpec: figureSpecSchema,
  })
  .optional();

export const listQuestionsQuerySchema = z.object({
  topicId: objectIdString.optional(),
  type: z.enum(QUESTION_TYPES).optional(),
  status: z.enum(QUESTION_STATUSES).optional(),
  chapterNo: z.coerce.number().int().min(1).max(20).optional(),
});

export const createQuestionSchema = z
  .object({
    topicId: objectIdString,
    type: z.enum(QUESTION_TYPES),
    stem: z.string().trim().min(1).max(4000).optional(),
    text: z.string().trim().min(1).max(4000).optional(),
    options: z.array(optionObjectSchema).max(4).optional().default([]),
    answerKey: z.string().trim().min(1).max(3000).optional(),
    answer: z.string().trim().min(1).max(3000).optional(),
    solutionSteps: z.array(z.string().trim().min(1).max(1000)).optional().default([]),
    markingScheme: z.array(markingStepSchema).optional().default([]),
    figureSpec: figureSpecSchema,
    assertion: z.string().trim().max(1500).optional(),
    reason: z.string().trim().max(1500).optional(),
    caseStudy: caseStudyObjectSchema,
    alternative: alternativeObjectSchema,
    explanation: z.string().trim().max(3000).optional().default(""),
    marks: z.coerce.number().int().min(1).max(20),
    competencyBased: z.boolean().optional().default(false),
    bloomLevel: z.enum(BLOOM_LEVELS),
    competencyTag: z.string().trim().min(2).max(120).default("Conceptual Understanding"),
    difficulty: z.enum(QUESTION_DIFFICULTIES).default("medium"),
    chapterNo: z.coerce.number().int().min(1).max(20).optional(),
    unit: z.enum(CBSE_MATHS_UNITS).optional(),
    status: z.enum(QUESTION_STATUSES).optional().default("draft"),
    source: z.enum(QUESTION_SOURCES).optional().default("teacher"),
  })
  .transform((data) => {
    const stem =
      data.stem ||
      data.text ||
      (data.type === "assertion_reason" && data.assertion && data.reason
        ? `Assertion (A): ${data.assertion}\nReason (R): ${data.reason}`
        : data.type === "case" && data.caseStudy?.passage
          ? data.caseStudy.passage
          : "");
    const answerKey =
      data.answerKey ||
      data.answer ||
      (data.type === "case" && data.caseStudy?.subParts?.length
        ? data.caseStudy.subParts.map((p) => `(${p.label}) ${p.answerKey}`).join(" | ")
        : "");
    return {
      ...data,
      stem,
      text: stem,
      answerKey,
      answer: answerKey,
    };
  })
  .superRefine((data, ctx) => {
    const quality = validateQuestionQuality(data);
    if (!quality.valid) {
      for (const message of quality.errors) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["stem"],
          message,
        });
      }
    }
  });

const bloomMixSchema = z
  .partialRecord(z.enum(BLOOM_LEVELS), z.coerce.number().int().min(0).max(100))
  .optional();

export const preboardSectionSchema = z.object({
  name: z.string().trim().min(1).max(80),
  label: z.string().trim().max(120).optional(),
  type: z.enum(QUESTION_TYPES),
  allowedTypes: z.array(z.enum(QUESTION_TYPES)).min(1).max(6).optional(),
  typeCounts: z.record(z.string(), z.coerce.number().int().min(0).max(100)).optional(),
  count: z.coerce.number().int().min(1).max(100),
  marksEach: z.coerce.number().int().min(1).max(20),
  internalChoiceCount: z.coerce.number().int().min(0).max(20).optional(),
  minDistinctChapters: z.coerce.number().int().min(0).max(20).optional(),
  maxPerChapter: z.coerce.number().int().min(1).max(20).optional(),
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
  schoolName: z.string().trim().max(180).optional(),
  class: z.string().trim().min(1).max(40).default("Class X"),
  subject: z.string().trim().min(1).max(80).default("Mathematics (Standard)"),
  subjectCode: z.string().trim().max(20).optional(),
  durationMinutes: z.coerce.number().int().min(30).max(300).optional(),
  sections: z.array(preboardSectionSchema).min(1).max(10),
  enforceSpreadRules: z.boolean().optional(),
});

export const generateQuestionsSchema = z
  .object({
    chapterNo: z.coerce.number().int().min(1).max(14),
    topicId: objectIdString.optional(),
    type: z.enum(QUESTION_TYPES),
    marks: z.coerce.number().int().min(1).max(5),
    bloomLevel: z.enum(BLOOM_LEVELS).default("Apply"),
    competencyBased: z.boolean().optional().default(false),
    count: z.coerce.number().int().min(1).max(5).default(2),
  })
  .strict();

export const updateQuestionSchema = z.object({
  stem: z.string().trim().min(1).max(4000).optional(),
  options: z.array(optionObjectSchema).max(4).optional(),
  answerKey: z.string().trim().min(1).max(3000).optional(),
  solutionSteps: z.array(z.string().trim().min(1).max(1000)).optional(),
  markingScheme: z.array(markingStepSchema).optional(),
  assertion: z.string().trim().max(1500).optional(),
  reason: z.string().trim().max(1500).optional(),
  caseStudy: caseStudyObjectSchema,
  alternative: alternativeObjectSchema,
  figureSpec: figureSpecSchema.nullable(),
  competencyBased: z.boolean().optional(),
  difficulty: z.enum(QUESTION_DIFFICULTIES).optional(),
  bloomLevel: z.enum(BLOOM_LEVELS).optional(),
});

export const rejectQuestionSchema = z.object({
  reason: z.string().trim().max(500).optional().default("Rejected during teacher review."),
});

export const chapterAssessmentSchema = z
  .object({
    chapterNos: z.array(z.coerce.number().int().min(1).max(14)).min(1).max(14),
    preset: z.enum(["quick-quiz", "unit-test", "multi-chapter", "full-syllabus"]),
    title: z.string().trim().min(3).max(180).optional(),
  })
  .strict();

export function validateObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

export function formatZodError(error) {
  return error.issues
    .map((issue) => `${issue.path.join(".") || "input"}: ${issue.message}`)
    .join("; ");
}
