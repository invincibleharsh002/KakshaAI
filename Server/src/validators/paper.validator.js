import mongoose from "mongoose";
import { z } from "zod";

export const citationSchema = z.object({
  kind: z.enum(["ncert", "pyq", "syllabus"]),
  sourceFile: z.string().trim().max(260).optional().default(""),
  relativePath: z.string().trim().max(400).optional().default(""),
  pageNumber: z.coerce.number().int().min(1).max(2000).optional(),
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  pyqId: z.string().trim().max(120).optional(),
  excerpt: z.string().trim().max(600).optional().default(""),
});

export const sectionSchema = z.object({
  name: z.string().trim().min(2).max(80),
  type: z.enum([
    "MCQ",
    "Assertion-Reason",
    "Short Answer",
    "Case-Based",
    "Long Answer",
  ]),
  count: z.coerce.number().int().min(1).max(100),
  marksPerQuestion: z.coerce.number().int().min(1).max(20),
});

export const generateSamplePaperSchema = z.object({
  board: z.string().trim().min(1).max(40).default("CBSE"),
  classLevel: z.string().trim().min(1).max(40).default("Class 10"),
  subject: z.enum(["Mathematics", "Science"]),
  examYear: z.coerce.number().int().min(2025).max(2100),
  patternPreset: z.string().trim().min(2).max(80).default("CBSE 2026 Pre-Board"),
  paperStream: z.enum(["Standard", "Basic", "General"]).optional().default("Standard"),
  examTitle: z.string().trim().max(160).optional(),
  totalMarks: z.coerce.number().int().min(1).max(200),
  durationMinutes: z.coerce.number().int().min(30).max(300),
  sections: z.array(sectionSchema).min(1).max(10),
  chapterWeightages: z
    .array(
      z.object({
        chapterNumber: z.coerce.number().int().min(1).max(40),
        weightage: z.coerce.number().int().min(1).max(100),
      }),
    )
    .max(40)
    .optional()
    .default([]),
  referencedPyqIds: z.array(z.string().trim().max(64)).max(30).optional().default([]),
  serverPaperPaths: z.array(z.string().trim().max(400)).max(25).optional().default([]),
});

export const patchSamplePaperSchema = z
  .object({
    status: z.enum(["draft", "approved", "archived"]).optional(),
    sections: z
      .array(
        z.object({
          _id: z.string().optional(),
          section: z.string().trim().min(1).max(80),
          questionNumber: z.string().trim().min(1).max(20),
          type: z.string().trim().min(1).max(80),
          chapterNumber: z.coerce.number().int().min(1).max(40).optional(),
          chapterTitle: z.string().trim().max(160).optional(),
          prompt: z.string().trim().min(3).max(3000),
          marks: z.coerce.number().int().min(0).max(20),
          answer: z.string().trim().max(3000).optional(),
          markingScheme: z.string().trim().max(3000).optional(),
          citations: z.array(citationSchema).max(20).optional(),
          status: z.enum(["draft", "approved", "rejected"]).optional(),
          duplicateWarning: z.boolean().optional(),
        }),
      )
      .optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one editable field is required.",
  });

export const pyqUploadMetadataSchema = z.object({
  board: z.string().trim().min(1).max(40).default("CBSE"),
  classLevel: z.string().trim().min(1).max(40).default("Class 10"),
  subject: z.enum(["Mathematics", "Science"]),
  year: z.coerce.number().int().min(2000).max(2100),
  paperCode: z.string().trim().min(1).max(100),
});

export function validateObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

export function formatZodError(error) {
  return error.issues
    .map((issue) => `${issue.path.join(".") || "input"}: ${issue.message}`)
    .join("; ");
}
