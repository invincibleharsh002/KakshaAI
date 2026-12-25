import { GoogleGenAI } from "@google/genai";
import { env } from "../config/env.js";

let cachedClient = null;

function getGenAIClient() {
  if (!env.GEMINI_API_KEY) {
    const error = new Error(
      "GEMINI_API_KEY is not configured. Set it in Server/.env to generate embeddings.",
    );
    error.statusCode = 503;
    throw error;
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  }
  return cachedClient;
}

/**
 * L2-normalizes a vector so cosine similarity and dot product are well-behaved
 * even when using reduced Matryoshka dimensions (e.g. 768 on gemini-embedding-001).
 */
export function l2Normalize(vector) {
  if (!Array.isArray(vector) || vector.length === 0) return [];
  let sumSq = 0;
  for (let i = 0; i < vector.length; i += 1) {
    const val = Number(vector[i]) || 0;
    sumSq += val * val;
  }
  const norm = Math.sqrt(sumSq);
  if (norm === 0) return vector.map(() => 0);
  return vector.map((v) => (Number(v) || 0) / norm);
}

function isRetryableError(error) {
  const status = error?.status ?? error?.statusCode ?? error?.code;
  if (status === 429 || status === 500 || status === 502 || status === 503 || status === 504) {
    return true;
  }
  const msg = String(error?.message || "").toLowerCase();
  return (
    msg.includes("429") ||
    msg.includes("rate limit") ||
    msg.includes("resource_exhausted") ||
    msg.includes("quota") ||
    msg.includes("timeout") ||
    msg.includes("econnreset") ||
    msg.includes("unavailable")
  );
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withRetry(fn, { maxRetries = 4, baseDelayMs = 1000 } = {}) {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (error) {
      attempt += 1;
      if (attempt > maxRetries || !isRetryableError(error)) {
        throw error;
      }
      const jitter = Math.floor(Math.random() * 400);
      const delayMs = baseDelayMs * 2 ** (attempt - 1) + jitter;
      console.warn(
        `[embedding] Transient error (attempt ${attempt}/${maxRetries}), retrying in ${delayMs}ms...`,
      );
      await sleep(delayMs);
    }
  }
}

function isEmbedding2Model(modelName) {
  return String(modelName || "").toLowerCase().includes("gemini-embedding-2");
}

/**
 * Embeds a single query string for retrieval.
 */
export async function embedQuery(query, { model = env.EMBEDDING_MODEL, dim = env.EMBEDDING_DIM } = {}) {
  const ai = getGenAIClient();
  const cleanQuery = String(query || "").trim();
  if (!cleanQuery) {
    throw new Error("Query text must not be empty.");
  }

  const useV2 = isEmbedding2Model(model);
  const contents = useV2 ? `task: search result | query: ${cleanQuery}` : cleanQuery;
  const config = useV2
    ? { outputDimensionality: dim }
    : { taskType: "RETRIEVAL_QUERY", outputDimensionality: dim };

  const response = await withRetry(() =>
    ai.models.embedContent({
      model,
      contents,
      config,
    }),
  );

  const values = response?.embeddings?.[0]?.values;
  if (!Array.isArray(values) || values.length === 0) {
    throw new Error("Embedding API returned an empty vector for query.");
  }

  return dim < 3072 ? l2Normalize(values) : values;
}

/**
 * Embeds an array of document chunks in batches with retry and rate-limit backoff.
 * Each item is { text, title? }.
 */
export async function embedDocumentsInBatches(
  items,
  {
    model = env.EMBEDDING_MODEL,
    dim = env.EMBEDDING_DIM,
    batchSize = 16,
    delayBetweenBatchesMs = 250,
    maxRetries = 4,
  } = {},
) {
  const ai = getGenAIClient();
  const useV2 = isEmbedding2Model(model);
  const results = [];

  for (let start = 0; start < items.length; start += batchSize) {
    const batch = items.slice(start, start + batchSize);

    if (useV2) {
      // gemini-embedding-2 aggregates list inputs into one embedding, so embed individually.
      for (const item of batch) {
        const formatted = item.title
          ? `title: ${item.title} | text: ${item.text}`
          : item.text;
        const response = await withRetry(
          () =>
            ai.models.embedContent({
              model,
              contents: formatted,
              config: { outputDimensionality: dim },
            }),
          { maxRetries },
        );
        const values = response?.embeddings?.[0]?.values;
        if (!Array.isArray(values) || values.length === 0) {
          throw new Error("Embedding API returned an empty document vector.");
        }
        results.push(dim < 3072 ? l2Normalize(values) : values);
      }
    } else {
      // gemini-embedding-001 returns one embedding per string in contents array.
      const texts = batch.map((item) => item.text);
      const response = await withRetry(
        () =>
          ai.models.embedContent({
            model,
            contents: texts,
            config: {
              taskType: "RETRIEVAL_DOCUMENT",
              outputDimensionality: dim,
            },
          }),
        { maxRetries },
      );

      const embeddings = response?.embeddings || [];
      if (embeddings.length !== batch.length) {
        throw new Error(
          `Expected ${batch.length} embeddings from ${model}, received ${embeddings.length}.`,
        );
      }
      for (const emb of embeddings) {
        const values = emb?.values;
        if (!Array.isArray(values) || values.length === 0) {
          throw new Error("Embedding API returned an empty vector in batch.");
        }
        results.push(dim < 3072 ? l2Normalize(values) : values);
      }
    }

    if (start + batchSize < items.length && delayBetweenBatchesMs > 0) {
      await sleep(delayBetweenBatchesMs);
    }
  }

  return results;
}
