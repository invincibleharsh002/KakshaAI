import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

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
  EMBEDDING_MODEL: z.string().trim().min(1).default("gemini-embedding-001"),
  EMBEDDING_DIM: z.coerce.number().int().min(128).max(3072).default(768),
  VECTOR_INDEX_NAME: z.string().trim().min(1).default("chunk_embedding_index"),
  PYQ_MAX_UPLOAD_BYTES: z.coerce
    .number()
    .int()
    .positive()
    .default(25 * 1024 * 1024),
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
  console.error("Invalid server environment configuration:");
  for (const issue of result.error.issues) {
    console.error(`- ${issue.path.join(".")}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = result.data;
