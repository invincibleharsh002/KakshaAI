import { z } from "zod";

const optionTypeEnum = z.enum(["ABCD", "ABCDE", "ABC", "TF", "1234"]);

const headerMetadataFields = {
  setCode: z.enum(["A", "B", "C", "D"]).default("A"),
  setCodes: z.array(z.enum(["A", "B", "C", "D"])).min(1).max(4).optional(),
  rollDigits: z.coerce.number().int().min(4).max(8).default(6),
  schoolName: z.string().trim().min(1).max(120).optional().default("KakshaAI Examination"),
  subjectName: z.string().trim().max(80).optional().default("Mathematics (Standard)"),
  classSection: z.string().trim().max(40).optional().default(""),
  assessmentNumber: z.string().trim().max(40).optional().default(""),
  totalMarks: z.union([z.coerce.number().min(0).max(500), z.literal("")]).optional().default(""),
  examDate: z.string().trim().max(32).optional().default(""),
  optionType: optionTypeEnum.optional().default("ABCD"),
};

export const generateOmrBodySchema = z
  .object({
    ...headerMetadataFields,
    questionCount: z.coerce.number().int().min(1).max(60).optional(),
  })
  .strict();

export const customOmrBodySchema = z
  .object({
    ...headerMetadataFields,
    title: z.string().trim().max(120).optional().default("OMR Answer Sheet"),
    questionCount: z.coerce.number().int().min(1).max(60).default(20),
  })
  .strict();

const detectedAnswerSchema = z.object({
  questionNumber: z.coerce.number().int().min(1).max(60),
  marked: z.string().trim().max(8).optional().default(""),
  status: z.enum(["marked", "blank", "multiple"]).default("blank"),
  confidence: z.coerce.number().min(0).max(1).optional().default(1),
  flagged: z.boolean().optional().default(false),
});

const reviewedSheetSchema = z.object({
  rollNumber: z.string().trim().min(1).max(20),
  setCode: z.enum(["A", "B", "C", "D"]).default("A"),
  answers: z.array(detectedAnswerSchema).min(1).max(60),
  flags: z.array(z.string().trim().max(120)).max(30).optional().default([]),
});

export const scoreOmrBatchSchema = z
  .object({
    sheets: z.array(reviewedSheetSchema).min(1).max(200),
    classSalt: z.string().trim().min(4).max(80).default("class10-default-salt"),
    negativeMarking: z.coerce.number().min(0).max(2).default(0),
    blankCountsAsZero: z.boolean().default(true),
  })
  .strict();
