import { z } from "zod";

/**
 * Sanitizes untrusted user query text by removing ASCII control characters
 * and collapsing repeated whitespace without altering mathematical symbols.
 */
export function sanitizeSearchQuery(raw) {
  return String(raw)
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export const knowledgeSearchSchema = z
  .object({
    query: z
      .string({ error: "query must be a string." })
      .max(300, "query must be at most 300 characters.")
      .transform(sanitizeSearchQuery)
      .refine((val) => val.length >= 1, {
        message: "query must not be empty.",
      })
      .refine((val) => val.length <= 300, {
        message: "query must be at most 300 characters.",
      }),
    chapterNo: z
      .preprocess(
        (val) => (val === "" || val === null ? undefined : val),
        z.coerce.number().int().min(1).max(20).optional(),
      ),
    topK: z.coerce.number().int().min(1).max(20).default(5),
  })
  .strict();

export function formatZodError(error) {
  return error.issues
    .map((issue) => {
      const path = issue.path.length ? `${issue.path.join(".")}: ` : "";
      return `${path}${issue.message}`;
    })
    .join("; ");
}
