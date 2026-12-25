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

function inferChapterNoFromFilename(filename) {
  const match = filename.match(/chapter-(\d+)/i);
  if (match) return Number(match[1]);
  return null;
}

function inferChapterNoFromMarkdown(markdown) {
  const frontmatterMatch = markdown.match(/chapterNo\s*:\s*(\d+)/i);
  if (frontmatterMatch) return Number(frontmatterMatch[1]);
  const h1Match = markdown.match(/^#\s+Chapter\s+(\d+)\b/im);
  if (h1Match) return Number(h1Match[1]);
  return null;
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
    .filter((entry) => entry.isFile() && /^chapter-\d+\.md$/i.test(entry.name))
    .map((entry) => ({
      filePath: path.join(NCERT_DATA_DIR, entry.name),
      relativePath: `data/ncert/${entry.name}`,
      chapterNo: inferChapterNoFromFilename(entry.name),
      source: "ncert",
    }))
    .filter((item) => (chapter == null ? true : item.chapterNo === chapter))
    .sort((a, b) => (a.chapterNo || 0) - (b.chapterNo || 0));

  return files;
}

async function findTopicForChapter(chapterNo) {
  if (chapterNo == null) return null;
  const topic = await Topic.findOne({
    subject: "Mathematics",
    $or: [{ chapterNo }, { chapterNumber: chapterNo }],
  })
    .sort({ weightage: -1, createdAt: 1 })
    .lean();
  return topic || null;
}

async function ingestFile(fileInfo, { batchSize, dryRun }) {
  const rawMarkdown = await fs.readFile(fileInfo.filePath, "utf8");
  const fileName = path.basename(fileInfo.filePath);
  const chapterNo =
    fileInfo.chapterNo ?? inferChapterNoFromMarkdown(rawMarkdown) ?? 4;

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
      skipped: true,
      error: "No chunks extracted from markdown file.",
    };
  }

  const topic = dryRun ? null : await findTopicForChapter(chapterNo);
  const chapterName =
    topic?.chapter ||
    CHAPTER_MAP.get(chapterNo) ||
    parsedTitle.replace(/^Chapter\s+\d+\s*[:–-]?\s*/i, "").trim() ||
    `Chapter ${chapterNo}`;

  if (dryRun) {
    return {
      fileName,
      chapterNo,
      chapter: chapterName,
      chunksUpserted: chunks.length,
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

  const bulkOps = chunks.map((chunk, idx) => {
    const chunkKey = `${fileInfo.source}:ch${chapterNo}:${fileInfo.relativePath}:${idx}`;
    return {
      updateOne: {
        filter: { chunkKey },
        update: {
          $set: {
            topicId: topic?._id || null,
            board: "CBSE",
            classLevel: "Class 10",
            subject: "Mathematics",
            chapterNo,
            chapterNumber: chapterNo,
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
        },
        upsert: true,
      },
    };
  });

  await Chunk.bulkWrite(bulkOps, { ordered: true });

  // Remove any stale tail chunks from previous longer versions of this same file.
  await Chunk.deleteMany({
    source: fileInfo.source,
    relativePath: fileInfo.relativePath,
    chunkIndex: { $gte: chunks.length },
  });

  return {
    fileName,
    chapterNo,
    chapter: chapterName,
    topicLinked: Boolean(topic?._id),
    chunksUpserted: chunks.length,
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
      };
      prev.chunks += result.chunksUpserted;
      summaryByChapter.set(result.chapterNo, prev);
      console.info(
        `[ingest] Chapter ${result.chapterNo} (${result.chapter}): upserted ${result.chunksUpserted} chunk(s) from ${result.fileName}${result.topicLinked === false ? " [no matching Topic found]" : ""}`,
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
    console.info(`  Chapter ${String(row.chapterNo).padStart(2, "0")} (${row.chapter}): ${row.chunks} chunk(s)`);
  }
  console.info(`  Total chunks processed: ${totalChunks}`);
  console.info(`  Failures: ${failures.length}`);
  if (failures.length > 0) {
    for (const fail of failures) {
      console.error(`    - ${fail.file}: ${fail.reason}`);
    }
    process.exitCode = 1;
  }
}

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
