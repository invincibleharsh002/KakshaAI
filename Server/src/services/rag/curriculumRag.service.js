import mongoose from "mongoose";
import { inferCorpusMetadata } from "../../constants/ncertCatalog.js";
import Chunk from "../../models/Chunk.model.js";
import { extractPdfChunks, scanLocalCorpusPdfs } from "./pdfChunker.service.js";

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function scoreTextMatch(chunk, query) {
  if (!query) return 1;
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) return 1;

  const haystack = `${chunk.heading || ""} ${chunk.content || ""}`.toLowerCase();
  const terms = normalizedQuery.split(/\s+/).filter((term) => term.length >= 2);

  let score = 0;
  if (haystack.includes(normalizedQuery)) {
    score += 10;
  }

  for (const term of terms) {
    const matches = haystack.match(new RegExp(escapeRegExp(term), "g"));
    if (matches) {
      score += Math.min(matches.length, 5) * 2;
    }
    if ((chunk.heading || "").toLowerCase().includes(term)) {
      score += 4;
    }
  }

  return score;
}

/**
 * Lists local NCERT corpus PDFs enriched with MongoDB chunk indexing counts when connected.
 */
export async function listCorpusStatus({ subject, chapterNumber } = {}) {
  const localFiles = await scanLocalCorpusPdfs();
  const dbConnected = mongoose.connection.readyState === 1;

  let indexStatsMap = new Map();
  if (dbConnected) {
    const stats = await Chunk.aggregate([
      {
        $group: {
          _id: "$relativePath",
          indexedChunks: { $sum: 1 },
          lastIndexedAt: { $max: "$updatedAt" },
        },
      },
    ]);

    indexStatsMap = new Map(
      stats.map((row) => [
        row._id,
        {
          indexedChunks: row.indexedChunks,
          lastIndexedAt: row.lastIndexedAt,
        },
      ]),
    );
  }

  const enriched = localFiles
    .filter((file) => {
      if (subject && file.subject.toLowerCase() !== subject.toLowerCase()) {
        return false;
      }
      if (
        chapterNumber !== undefined &&
        chapterNumber !== null &&
        chapterNumber !== "" &&
        file.chapterNumber !== null &&
        file.chapterNumber !== Number(chapterNumber)
      ) {
        return false;
      }
      return true;
    })
    .map((file) => {
      const stats = indexStatsMap.get(file.relativePath);
      return {
        ...file,
        indexed: Boolean(stats && stats.indexedChunks > 0),
        indexedChunks: stats?.indexedChunks || 0,
        lastIndexedAt: stats?.lastIndexedAt || null,
      };
    });

  return {
    dbConnected,
    files: enriched,
    totalFiles: enriched.length,
    indexedFiles: enriched.filter((f) => f.indexed).length,
    totalIndexedChunks: enriched.reduce((sum, f) => sum + f.indexedChunks, 0),
  };
}

/**
 * Parses and indexes a single NCERT or Competency PDF into MongoDB Chunk documents.
 */
export async function ingestCorpusPdf(relativePath) {
  const extracted = await extractPdfChunks(relativePath);
  if (extracted.chunks.length === 0) {
    const error = new Error(
      `No extractable text chunks found in ${extracted.metadata.sourceFile}.`,
    );
    error.statusCode = 422;
    throw error;
  }

  await Chunk.deleteMany({ relativePath: extracted.metadata.relativePath });
  await Chunk.insertMany(extracted.chunks, { ordered: true });

  return {
    sourceFile: extracted.metadata.sourceFile,
    relativePath: extracted.metadata.relativePath,
    chapterNumber: extracted.metadata.chapterNumber,
    chapterTitle: extracted.metadata.chapterTitle,
    totalPages: extracted.totalPages,
    chunksStored: extracted.chunks.length,
  };
}

/**
 * Indexes all discovered local corpus PDFs sequentially.
 */
export async function ingestAllCorpusPdfs() {
  const files = await scanLocalCorpusPdfs();
  const results = [];

  for (const file of files) {
    const res = await ingestCorpusPdf(file.relativePath);
    results.push(res);
  }

  return {
    filesProcessed: results.length,
    totalChunksStored: results.reduce((sum, r) => sum + r.chunksStored, 0),
    results,
  };
}

/**
 * Searches indexed MongoDB chunks, or previews a local PDF directly when DB is offline.
 */
export async function searchCurriculumChunks({
  subject = "Mathematics",
  chapterNumber,
  relativePath,
  query = "",
  limit = 12,
} = {}) {
  const dbConnected = mongoose.connection.readyState === 1;
  const maxResults = Math.min(Math.max(Number(limit) || 12, 1), 30);

  if (dbConnected) {
    const filter = {};
    if (subject) filter.subject = subject;
    if (relativePath) {
      filter.relativePath = relativePath.replaceAll("\\", "/");
    } else if (chapterNumber !== undefined && chapterNumber !== null && chapterNumber !== "") {
      filter.chapterNumber = Number(chapterNumber);
    }

    const trimmedQuery = query.trim();
    if (trimmedQuery) {
      const terms = trimmedQuery
        .split(/\s+/)
        .filter((t) => t.length >= 2)
        .map((t) => new RegExp(escapeRegExp(t), "i"));

      if (terms.length > 0) {
        filter.$or = [
          { content: { $in: terms } },
          { heading: { $in: terms } },
          { chapterTitle: { $in: terms } },
        ];
      }
    }

    const candidates = await Chunk.find(filter)
      .sort({ chapterNumber: 1, chunkIndex: 1 })
      .limit(trimmedQuery ? 120 : maxResults)
      .lean();

    const scored = candidates
      .map((chunk) => ({
        ...chunk,
        score: scoreTextMatch(chunk, trimmedQuery),
      }))
      .sort((a, b) => (trimmedQuery ? b.score - a.score : a.chunkIndex - b.chunkIndex))
      .slice(0, maxResults);

    if (scored.length > 0 || !relativePath) {
      return {
        source: "mongodb",
        dbConnected: true,
        totalMatches: scored.length,
        chunks: scored,
      };
    }
  }

  // Fallback local PDF preview when DB is disconnected or a chapter PDF hasn't been indexed yet.
  let targetPath = relativePath;
  if (!targetPath && chapterNumber) {
    const localFiles = await scanLocalCorpusPdfs();
    const match = localFiles.find((f) => f.chapterNumber === Number(chapterNumber));
    targetPath = match?.relativePath;
  }

  if (!targetPath) {
    return {
      source: dbConnected ? "mongodb" : "unavailable",
      dbConnected,
      totalMatches: 0,
      chunks: [],
    };
  }

  const extracted = await extractPdfChunks(targetPath);
  const trimmedQuery = query.trim();
  const scored = extracted.chunks
    .map((chunk, idx) => ({
      _id: `preview-${chunk.sourceFile}-${idx}`,
      ...inferCorpusMetadata(targetPath),
      ...chunk,
      score: scoreTextMatch(chunk, trimmedQuery),
    }))
    .filter((chunk) => (!trimmedQuery ? true : chunk.score > 0))
    .sort((a, b) => (trimmedQuery ? b.score - a.score : a.chunkIndex - b.chunkIndex))
    .slice(0, maxResults);

  return {
    source: "local-pdf-preview",
    dbConnected,
    totalMatches: scored.length,
    chunks: scored,
  };
}
