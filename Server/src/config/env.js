import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { z } from "zod";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const rawEnv = {
  ...process.env,
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY,
};

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(5000),
  MONGO_URI: z
    .string({
      error:
        "MONGO_URI is required. Copy Server/.env.example to Server/.env and set the URI.",
    })
    .min(1, "MONGO_URI is required. Set it in Server/.env."),
  CLIENT_URL: z.string().url(),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  JWT_SECRET: z.string().min(16).optional(),
  GEMINI_API_KEY: z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
    z.string().trim().min(1).optional(),
  ),
  GEMINI_MODEL: z.string().trim().min(1).default("gemini-helium"),
  EMBEDDING_MODEL: z.string().trim().min(1).default("gemini-embedding-001"),
  EMBEDDING_DIM: z.coerce.number().int().min(128).max(3072).default(768),
  VECTOR_INDEX_NAME: z.string().trim().min(1).default("chunk_embedding_index"),
  DUPLICATE_SIMILARITY_THRESHOLD: z.coerce.number().min(0.5).max(0.999).default(0.9),
  CHAPTER_CONSISTENCY_THRESHOLD: z.coerce.number().min(0.2).max(0.99).default(0.55),
  PYQ_MAX_UPLOAD_BYTES: z.coerce
    .number()
    .int()
    .positive()
    .default(25 * 1024 * 1024),
});

const result = envSchema.safeParse(rawEnv);

if (!result.success) {
  console.error("Invalid server environment configuration:");
  for (const issue of result.error.issues) {
    console.error(`- ${issue.path.join(".")}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = result.data;
