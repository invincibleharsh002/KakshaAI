import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import { env } from "../config/env.js";
import { CLASS_10_MATHS_CHAPTERS } from "../constants/ncertCatalog.js";
import Chunk from "../models/Chunk.model.js";
import Topic from "../models/Topic.model.js";
import { embedDocumentsInBatches } from "../services/embedding.service.js";
import { cosineSimilarity } from "../services/retrieval.service.js";
import { chunkMarkdownDocument } from "./chunker.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_ROOT = path.resolve(__dirname, "../..");
const NCERT_DATA_DIR = path.join(SERVER_ROOT, "data", "ncert");
const SAMPLE_DATA_DIR = path.join(SERVER_ROOT, "data", "sample");

const CHAPTER_MAP = new Map(
  CLASS_10_MATHS_CHAPTERS.map((ch) => [ch.number, ch.title]),
);

function parseCliArgs(argv) {
  const options = {
    chapter: null,
    sample: false,
    dryRun: false,
    batchSize: 16,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--chapter" && argv[i + 1]) {
      const num = Number(argv[i + 1]);
      if (!Number.isInteger(num) || num < 1) {
        throw new Error(`Invalid --chapter value: ${argv[i + 1]}`);
      }
      options.chapter = num;
      i += 1;
    } else if (arg.startsWith("--chapter=")) {
      const num = Number(arg.split("=")[1]);
      if (!Number.isInteger(num) || num < 1) {
        throw new Error(`Invalid --chapter value: ${arg}`);
      }
      options.chapter = num;
    } else if (arg === "--sample") {
      options.sample = true;
    } else if (arg === "--dry-run") {
      options.dryRun = true;
    } else if (arg === "--batch-size" && argv[i + 1]) {
      const size = Number(argv[i + 1]);
      if (Number.isInteger(size) && size >= 1 && size <= 100) {
        options.batchSize = size;
      }
      i += 1;
    }
  }

  return options;
}

export function inferChapterNoFromFilename(filename) {
  const match = String(filename || "").match(/chapter-(\d+)/i);
  if (match) return Number(match[1]);
  return null;
}

export function inferChapterNoFromMarkdown(markdown) {
  const frontmatterMatch = String(markdown || "").match(/chapterNo\s*:\s*(\d+)/i);
  if (frontmatterMatch) return Number(frontmatterMatch[1]);
  const h1Match = String(markdown || "").match(/^#\s+Chapter\s+(\d+)\b/im);
  if (h1Match) return Number(h1Match[1]);
  return null;
}

/**
 * Resolves chapterNo strictly from filename or markdown header.
 * Never falls back to a hardcoded default chapter; throws with filename on failure.
 */
export function resolveChapterNoOrThrow(fileInfo, rawMarkdown) {
  const fromFile = fileInfo.chapterNo ?? inferChapterNoFromFilename(path.basename(fileInfo.filePath));
  const fromMarkdown = inferChapterNoFromMarkdown(rawMarkdown);
  const resolved = fromFile ?? fromMarkdown;
  if (!Number.isInteger(resolved) || resolved < 1) {
    throw new Error(
      `Cannot determine chapterNo for file "${fileInfo.relativePath || fileInfo.filePath}". Name files "chapter-XX.md" or include "# Chapter X" / "chapterNo: X".`,
    );
  }
  return resolved;
}

function tokenizeKeywords(text) {
  return String(text || "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4 && !["chapter", "section", "class", "maths", "using", "their", "given"].includes(w));
}

/**
 * Maps a chunk to a Topic within its chapter:
 * 1. Heading keyword match against topic title / topicKey slug first.
 * 2. Fallback to embedding cosine similarity against topics' learningOutcome embeddings.
 */
export function matchChunkToTopic(chunk, chunkEmbedding, chapterTopics, topicOutcomeEmbeddings = []) {
  if (!Array.isArray(chapterTopics) || chapterTopics.length === 0) {
    return { topic: null, method: "unmapped", score: 0 };
  }

  // Stage 1: Heading keyword match
  const headingLower = String(chunk.heading || "").toLowerCase();
  const headingTokens = new Set(tokenizeKeywords(headingLower));

  let bestKeywordTopic = null;
  let bestKeywordScore = 0;
  for (const t of chapterTopics) {
    const topicTokens = tokenizeKeywords(`${t.topic} ${(t.topicKey || "").replace(/^ch\d+\./i, "")}`);
    let matches = 0;
    for (const kw of new Set(topicTokens)) {
      if (headingTokens.has(kw) || headingLower.includes(kw)) {
        matches += 1;
      }
    }
    if (matches > bestKeywordScore) {
      bestKeywordScore = matches;
      bestKeywordTopic = t;
    }
  }

  if (bestKeywordTopic && bestKeywordScore >= 1) {
    return { topic: bestKeywordTopic, method: "heading-keyword", score: bestKeywordScore };
  }

  // Stage 2: Embedding similarity to topics' learningOutcome text
  if (
    Array.isArray(chunkEmbedding) &&
    chunkEmbedding.length > 0 &&
    topicOutcomeEmbeddings.length === chapterTopics.length
  ) {
    let bestEmbTopic = null;
    let bestSim = -1;
    for (let i = 0; i < chapterTopics.length; i += 1) {
      const sim = cosineSimilarity(chunkEmbedding, topicOutcomeEmbeddings[i]);
      if (sim > bestSim) {
        bestSim = sim;
        bestEmbTopic = chapterTopics[i];
      }
    }
    if (bestEmbTopic && bestSim >= 0.35) {
      return { topic: bestEmbTopic, method: "outcome-embedding", score: Number(bestSim.toFixed(4)) };
    }
  }

  return { topic: null, method: "unmapped", score: 0 };
}

async function discoverMarkdownFiles({ chapter, sample }) {
  if (sample) {
    const sampleFile = path.join(SAMPLE_DATA_DIR, "chapter-demo.md");
    await fs.access(sampleFile);
    return [{ filePath: sampleFile, relativePath: "data/sample/chapter-demo.md", source: "ncert" }];
  }

  let entries = [];
  try {
    entries = await fs.readdir(NCERT_DATA_DIR, { withFileTypes: true });
  } catch (error) {
    if (error.code === "ENOENT") {
      return [];
    }
    throw error;
  }

  const files = entries
    .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".md"))
    .map((entry) => ({
      filePath: path.join(NCERT_DATA_DIR, entry.name),
      relativePath: `data/ncert/${entry.name}`,
      chapterNo: inferChapterNoFromFilename(entry.name),
      source: "ncert",
    }))
    .filter((item) => (chapter == null ? true : item.chapterNo === chapter))
    .sort((a, b) => (a.chapterNo || 999) - (b.chapterNo || 999));

  return files;
}

async function ingestFile(fileInfo, { batchSize, dryRun }) {
  const rawMarkdown = await fs.readFile(fileInfo.filePath, "utf8");
  const fileName = path.basename(fileInfo.filePath);
  const chapterNo = resolveChapterNoOrThrow(fileInfo, rawMarkdown);

  const { chapterTitle: parsedTitle, chunks } = chunkMarkdownDocument(rawMarkdown, {
    minWords: 200,
    targetWords: 300,
    maxWords: 400,
    overlapWords: 40,
  });

  if (chunks.length === 0) {
    return {
      fileName,
      chapterNo,
      chunksUpserted: 0,
      unmappedChunks: 0,
      skipped: true,
      error: "No chunks extracted from markdown file.",
    };
  }

  const chapterTopics = dryRun
    ? []
    : await Topic.find({ subject: "Mathematics", chapterNo })
        .sort({ topicKey: 1 })
        .lean();

  const chapterName =
    chapterTopics[0]?.chapter ||
    CHAPTER_MAP.get(chapterNo) ||
    parsedTitle.replace(/^Chapter\s+\d+\s*[:–-]?\s*/i, "").trim() ||
    `Chapter ${chapterNo}`;

  if (dryRun) {
    return {
      fileName,
      chapterNo,
      chapter: chapterName,
      chunksUpserted: chunks.length,
      unmappedChunks: 0,
      dryRun: true,
    };
  }

  const embeddings = await embedDocumentsInBatches(
    chunks.map((chunk) => ({
      title: `${chapterName} — ${chunk.heading}`,
      text: chunk.text,
    })),
    {
      model: env.EMBEDDING_MODEL,
      dim: env.EMBEDDING_DIM,
      batchSize,
    },
  );

  // Embed topic learningOutcomes once per chapter for fallback topic mapping
  let topicOutcomeEmbeddings = [];
  if (chapterTopics.length > 0) {
    topicOutcomeEmbeddings = await embedDocumentsInBatches(
      chapterTopics.map((t) => ({
        title: `${t.chapter} — ${t.topic}`,
        text: `${t.topic}. ${t.learningOutcome}`,
      })),
      {
        model: env.EMBEDDING_MODEL,
        dim: env.EMBEDDING_DIM,
        batchSize,
      },
    );
  }

  let unmappedChunks = 0;
  const bulkOps = chunks.map((chunk, idx) => {
    const matched = matchChunkToTopic(chunk, embeddings[idx], chapterTopics, topicOutcomeEmbeddings);
    if (!matched.topic) unmappedChunks += 1;

    const chunkKey = `${fileInfo.source}:ch${chapterNo}:${fileInfo.relativePath}:${idx}`;
    return {
      updateOne: {
        filter: { chunkKey },
        update: {
          $set: {
            topicId: matched.topic?._id || null,
            topicKey: matched.topic?.topicKey || "",
            board: "CBSE",
            classLevel: "Class 10",
            subject: "Mathematics",
            chapterNo,
            chapter: chapterName,
            chapterTitle: chapterName,
            heading: chunk.heading,
            text: chunk.text,
            content: chunk.text,
            embedding: embeddings[idx],
            tokenCount: chunk.tokenCount,
            wordCount: chunk.wordCount,
            source: fileInfo.source,
            sourceFile: fileName,
            relativePath: fileInfo.relativePath,
            sourceType: "ncert-chapter",
            chunkIndex: idx,
            pageNumber: 1,
            chunkKey,
          },
          $unset: { chapterNumber: "" },
        },
        upsert: true,
      },
    };
  });

  await Chunk.bulkWrite(bulkOps, { ordered: true });

  await Chunk.deleteMany({
    source: fileInfo.source,
    relativePath: fileInfo.relativePath,
    chunkIndex: { $gte: chunks.length },
  });

  return {
    fileName,
    chapterNo,
    chapter: chapterName,
    chunksUpserted: chunks.length,
    unmappedChunks,
  };
}

async function main() {
  const options = parseCliArgs(process.argv.slice(2));
  const files = await discoverMarkdownFiles(options);

  if (files.length === 0) {
    const targetHint = options.chapter
      ? `Server/data/ncert/chapter-${String(options.chapter).padStart(2, "0")}.md`
      : "Server/data/ncert/chapter-XX.md";
    console.warn(
      `No markdown files found matching ${targetHint}. Tip: run with --sample to ingest Server/data/sample/chapter-demo.md.`,
    );
    return;
  }

  console.info(
    `[ingest] Starting NCERT markdown ingestion (${files.length} file(s), model=${env.EMBEDDING_MODEL}, dim=${env.EMBEDDING_DIM}${options.dryRun ? ", DRY RUN" : ""})`,
  );

  if (!options.dryRun) {
    await connectDB();
  }

  const summaryByChapter = new Map();
  const failures = [];
  let totalUnmapped = 0;

  for (const fileInfo of files) {
    try {
      const result = await ingestFile(fileInfo, options);
      if (result.skipped) {
        failures.push({ file: result.fileName, reason: result.error });
        continue;
      }
      const prev = summaryByChapter.get(result.chapterNo) || {
        chapterNo: result.chapterNo,
        chapter: result.chapter,
        chunks: 0,
        unmapped: 0,
      };
      prev.chunks += result.chunksUpserted;
      prev.unmapped += result.unmappedChunks;
      totalUnmapped += result.unmappedChunks;
      summaryByChapter.set(result.chapterNo, prev);
      console.info(
        `[ingest] Chapter ${result.chapterNo} (${result.chapter}): upserted ${result.chunksUpserted} chunk(s) from ${result.fileName}${result.unmappedChunks > 0 ? ` [${result.unmappedChunks} unmapped]` : ""}`,
      );
    } catch (error) {
      failures.push({
        file: path.basename(fileInfo.filePath),
        reason: error.message || "Unknown ingestion error",
      });
      console.error(`[ingest] Failed ${path.basename(fileInfo.filePath)}: ${error.message}`);
    }
  }

  console.info("\n=== Ingestion Summary ===");
  let totalChunks = 0;
  for (const row of [...summaryByChapter.values()].sort((a, b) => a.chapterNo - b.chapterNo)) {
    totalChunks += row.chunks;
    console.info(
      `  Chapter ${String(row.chapterNo).padStart(2, "0")} (${row.chapter}): ${row.chunks} chunk(s), unmapped=${row.unmapped}`,
    );
  }
  console.info(`  Total chunks processed: ${totalChunks}`);
  console.info(`  Total unmapped chunks:  ${totalUnmapped}`);
  console.info(`  Failures:               ${failures.length}`);
  if (failures.length > 0) {
    for (const fail of failures) {
      console.error(`    - ${fail.file}: ${fail.reason}`);
    }
    process.exitCode = 1;
  }
}

if (import.meta.url === `file://${process.argv[1].replaceAll("\\", "/")}` || process.argv[1]?.endsWith("ingest.js")) {
  main()
    .catch((error) => {
      console.error(`[ingest] Fatal error: ${error.message}`);
      process.exitCode = 1;
    })
    .finally(async () => {
      if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
      }
    });
}
