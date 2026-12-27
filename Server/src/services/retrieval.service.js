import { env } from "../config/env.js";
import Chunk from "../models/Chunk.model.js";
import { embedQuery } from "./embedding.service.js";

/**
 * Computes cosine similarity between two numeric vectors of equal length.
 */
export function cosineSimilarity(vecA, vecB) {
  if (!Array.isArray(vecA) || !Array.isArray(vecB)) return 0;
  if (vecA.length === 0 || vecA.length !== vecB.length) return 0;

  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i += 1) {
    const a = Number(vecA[i]) || 0;
    const b = Number(vecB[i]) || 0;
    dot += a * b;
    normA += a * a;
    normB += b * b;
  }

  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0) return 0;
  return dot / denom;
}

function formatChunkResult(doc, score) {
  return {
    id: String(doc._id),
    topicId: doc.topicId ? String(doc.topicId) : null,
    topicKey: doc.topicKey || "",
    chapterNo: doc.chapterNo ?? null,
    chapter: doc.chapter || doc.chapterTitle || "",
    heading: doc.heading || "",
    text: doc.text || doc.content || "",
    tokenCount: doc.tokenCount ?? 0,
    source: doc.source || "ncert",
    score: Number(Number(score || 0).toFixed(6)),
  };
}

async function tryAtlasVectorSearch(queryVector, { chapterNo, topK, excludeIds }) {
  const fetchLimit = excludeIds.size > 0 ? Math.min(topK + excludeIds.size + 5, 40) : topK;
  const vectorSearchStage = {
    index: env.VECTOR_INDEX_NAME,
    path: "embedding",
    queryVector,
    numCandidates: Math.max(fetchLimit * 10, 50),
    limit: fetchLimit,
  };

  if (chapterNo != null) {
    vectorSearchStage.filter = { chapterNo: Number(chapterNo) };
  }

  const pipeline = [
    { $vectorSearch: vectorSearchStage },
    {
      $project: {
        topicId: 1,
        topicKey: 1,
        chapterNo: 1,
        chapter: 1,
        chapterTitle: 1,
        heading: 1,
        text: 1,
        content: 1,
        tokenCount: 1,
        source: 1,
        score: { $meta: "vectorSearchScore" },
      },
    },
  ];

  const rows = await Chunk.aggregate(pipeline);
  return rows
    .filter((row) => !excludeIds.has(String(row._id)))
    .slice(0, topK)
    .map((row) => formatChunkResult(row, row.score));
}

async function searchWithInNodeCosine(queryVector, { chapterNo, topK, excludeIds }) {
  const filter = {
    embedding: { $exists: true, $type: "array", $ne: [] },
  };
  if (chapterNo != null) {
    filter.chapterNo = Number(chapterNo);
  }

  const candidates = await Chunk.find(filter)
    .select("topicId topicKey chapterNo chapter chapterTitle heading text content tokenCount source embedding")
    .lean();

  const scored = [];
  for (const doc of candidates) {
    if (excludeIds.has(String(doc._id))) continue;
    if (!Array.isArray(doc.embedding) || doc.embedding.length !== queryVector.length) {
      continue;
    }
    const score = cosineSimilarity(queryVector, doc.embedding);
    scored.push(formatChunkResult(doc, score));
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK);
}

/**
 * Searches the corpus using a precomputed embedding vector (used by chapter-consistency validator).
 */
export async function searchByVector(queryVector, { chapterNo = null, topK = 5, excludeIds = [] } = {}) {
  const normalizedTopK = Math.min(Math.max(Number(topK) || 5, 1), 20);
  const normalizedChapterNo =
    chapterNo !== undefined && chapterNo !== null && chapterNo !== ""
      ? Number(chapterNo)
      : null;
  const excludeSet = new Set((excludeIds || []).map(String));

  try {
    const atlasResults = await tryAtlasVectorSearch(queryVector, {
      chapterNo: normalizedChapterNo,
      topK: normalizedTopK,
      excludeIds: excludeSet,
    });

    if (atlasResults.length > 0) {
      console.info(
        `[retrieval] Path: atlas-vector-search (index=${env.VECTOR_INDEX_NAME}, hits=${atlasResults.length})`,
      );
      return {
        results: atlasResults,
        retrievalPath: "atlas-vector-search",
      };
    }

    const existsFilter = {
      embedding: { $exists: true, $type: "array", $ne: [] },
      ...(normalizedChapterNo != null ? { chapterNo: normalizedChapterNo } : {}),
    };
    const hasEmbeddedChunks = await Chunk.exists(existsFilter);
    if (!hasEmbeddedChunks) {
      console.info(
        `[retrieval] Path: atlas-vector-search (index=${env.VECTOR_INDEX_NAME}, hits=0, no embedded chunks found)`,
      );
      return {
        results: [],
        retrievalPath: "atlas-vector-search",
      };
    }

    console.info(
      "[retrieval] Atlas $vectorSearch returned 0 hits while embedded chunks exist; falling back to in-node-cosine.",
    );
  } catch (error) {
    console.info(
      `[retrieval] Atlas $vectorSearch unavailable (${error.message}); falling back to in-node-cosine.`,
    );
  }

  const fallbackResults = await searchWithInNodeCosine(queryVector, {
    chapterNo: normalizedChapterNo,
    topK: normalizedTopK,
    excludeIds: excludeSet,
  });
  console.info(`[retrieval] Path: in-node-cosine (hits=${fallbackResults.length})`);

  return {
    results: fallbackResults,
    retrievalPath: "in-node-cosine",
  };
}

/**
 * Embeds a query and retrieves the top-K matching NCERT chunks.
 */
export async function search(query, { chapterNo, topK = 5, excludeIds = [] } = {}) {
  const queryVector = await embedQuery(query, {
    model: env.EMBEDDING_MODEL,
    dim: env.EMBEDDING_DIM,
  });

  return searchByVector(queryVector, { chapterNo, topK, excludeIds });
}
