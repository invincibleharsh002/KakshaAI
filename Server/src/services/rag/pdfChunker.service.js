import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PDFParse } from "pdf-parse";
import { inferCorpusMetadata } from "../../constants/ncertCatalog.js";

export const NCERT_DATA_ROOT = path.resolve(
  fileURLToPath(new URL("../../../../data/ncert-chunks", import.meta.url)),
);

const DEFAULT_CHUNK_SIZE = 1000;
const DEFAULT_CHUNK_OVERLAP = 160;

/**
 * Resolves a relative corpus path safely inside NCERT_DATA_ROOT.
 */
export function resolveSafeCorpusPath(relativePath) {
  if (!relativePath || typeof relativePath !== "string") {
    const error = new Error("A relative PDF path is required.");
    error.statusCode = 400;
    throw error;
  }

  const normalized = relativePath.replaceAll("\\", "/").replace(/^\/+/, "");
  const resolved = path.resolve(NCERT_DATA_ROOT, normalized);

  if (!resolved.startsWith(NCERT_DATA_ROOT + path.sep)) {
    const error = new Error("Invalid corpus file path.");
    error.statusCode = 400;
    throw error;
  }

  if (!resolved.toLowerCase().endsWith(".pdf")) {
    const error = new Error("Only PDF corpus files are supported.");
    error.statusCode = 400;
    throw error;
  }

  return { normalized, resolved };
}

/**
 * Recursively lists PDF files inside NCERT_DATA_ROOT.
 */
export async function scanLocalCorpusPdfs() {
  const results = [];

  async function walk(currentDir) {
    const entries = await fs.readdir(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        await walk(fullPath);
      } else if (entry.isSymbolicLink()) {
        const stat = await fs.stat(fullPath);
        if (stat.isDirectory()) {
          await walk(fullPath);
        }
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".pdf")) {
        const stat = await fs.stat(fullPath);
        const rel = path.relative(NCERT_DATA_ROOT, fullPath).replaceAll("\\", "/");
        results.push({
          ...inferCorpusMetadata(rel),
          sizeBytes: stat.size,
        });
      }
    }
  }

  try {
    await walk(NCERT_DATA_ROOT);
  } catch (error) {
    if (error.code === "ENOENT") {
      return [];
    }
    throw error;
  }

  // Deduplicate mirrored NCERT chapter PDFs and CFPQ copies across local + junction folders.
  // Prefer canonical Class-10-maths-ncert/ and Competency-based/ paths when duplicates exist.
  const deduped = [];
  const seenMirrorKeys = new Map();

  const sortedRaw = [...results].sort((a, b) => {
    const aPreferred =
      a.relativePath.startsWith("Class-10-maths-ncert/") ||
      a.relativePath.startsWith("Competency-based/");
    const bPreferred =
      b.relativePath.startsWith("Class-10-maths-ncert/") ||
      b.relativePath.startsWith("Competency-based/");
    if (aPreferred !== bPreferred) return aPreferred ? -1 : 1;
    return a.relativePath.localeCompare(b.relativePath);
  });

  for (const item of sortedRaw) {
    const lowerName = item.sourceFile.toLowerCase();
    const isMirrorCandidate =
      lowerName.startsWith("jemh1") || lowerName.includes("cfpq_maths10");
    if (isMirrorCandidate) {
      const mirrorKey = `${lowerName}:${item.sizeBytes}`;
      if (seenMirrorKeys.has(mirrorKey)) {
        continue;
      }
      seenMirrorKeys.set(mirrorKey, item.relativePath);
    }
    deduped.push(item);
  }

  return deduped.sort((a, b) => {
    const aNum = a.chapterNumber ?? 999;
    const bNum = b.chapterNumber ?? 999;
    if (aNum !== bNum) return aNum - bNum;
    return a.relativePath.localeCompare(b.relativePath);
  });
}

function cleanPageText(rawText) {
  return rawText
    .replace(/\r/g, "")
    .replace(/^--\s*\d+\s+of\s+\d+\s*--$/gm, "")
    .replace(/^\s*20\d{2}-\d{2}\s*$/gm, "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function detectHeading(text, previousHeading) {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  for (const line of lines.slice(0, 8)) {
    if (/^\d+(?:\.\d+)+\s+[A-Za-z]/.test(line) && line.length <= 90) {
      return line;
    }
    if (/^(Summary|EXERCISE\s+\d+\.\d+|Introduction)$/i.test(line)) {
      return line;
    }
  }
  return previousHeading;
}

function splitTextWithOverlap(text, maxChars = DEFAULT_CHUNK_SIZE, overlap = DEFAULT_CHUNK_OVERLAP) {
  if (text.length <= maxChars) {
    return [text];
  }

  const chunks = [];
  let cursor = 0;

  while (cursor < text.length) {
    let end = Math.min(cursor + maxChars, text.length);
    if (end < text.length) {
      const newlineBreak = text.lastIndexOf("\n", end);
      const sentenceBreak = text.lastIndexOf(". ", end);
      const spaceBreak = text.lastIndexOf(" ", end);

      if (newlineBreak > cursor + maxChars * 0.55) {
        end = newlineBreak;
      } else if (sentenceBreak > cursor + maxChars * 0.55) {
        end = sentenceBreak + 1;
      } else if (spaceBreak > cursor + maxChars * 0.5) {
        end = spaceBreak;
      }
    }

    const slice = text.slice(cursor, end).trim();
    if (slice) {
      chunks.push(slice);
    }

    if (end >= text.length) break;
    cursor = Math.max(end - overlap, cursor + 1);
  }

  return chunks;
}

/**
 * Extracts normalized, overlapping text chunks with page and heading metadata from a local PDF.
 */
export async function extractPdfChunks(relativePath, options = {}) {
  const { normalized, resolved } = resolveSafeCorpusPath(relativePath);
  const metadata = inferCorpusMetadata(normalized);
  const maxChars = options.maxChars || DEFAULT_CHUNK_SIZE;
  const overlap = options.overlap || DEFAULT_CHUNK_OVERLAP;

  const buffer = await fs.readFile(resolved);
  const parser = new PDFParse({ data: buffer });

  try {
    const result = await parser.getText();
    const chunks = [];
    let currentHeading = metadata.chapterTitle;
    let chunkIndex = 0;

    for (const page of result.pages || []) {
      const cleaned = cleanPageText(page.text || "");
      if (!cleaned || cleaned.length < 30) {
        continue;
      }

      currentHeading = detectHeading(cleaned, currentHeading);
      const parts = splitTextWithOverlap(cleaned, maxChars, overlap);

      for (const content of parts) {
        const wordCount = content.split(/\s+/).filter(Boolean).length;
        if (wordCount < 5) continue;

        chunks.push({
          ...metadata,
          chunkIndex,
          pageNumber: page.num,
          heading: currentHeading,
          content,
          wordCount,
        });
        chunkIndex += 1;
      }
    }

    return {
      metadata,
      totalPages: result.total || 0,
      chunks,
    };
  } finally {
    await parser.destroy();
  }
}
