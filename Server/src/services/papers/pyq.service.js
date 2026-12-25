import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PDFParse } from "pdf-parse";
import {
  resolveSafeCorpusPath,
  scanLocalCorpusPdfs,
} from "../rag/pdfChunker.service.js";

export const PYQ_DATA_ROOT = path.resolve(
  fileURLToPath(new URL("../../../../data/pyqs", import.meta.url)),
);

const BOARD_PAPER_SOURCE_TYPES = new Set([
  "board-paper",
  "question-bank",
  "competency-bank",
]);

export async function ensurePyqDirectory() {
  await fs.mkdir(PYQ_DATA_ROOT, { recursive: true });
  return PYQ_DATA_ROOT;
}

export function isValidPdfBuffer(buffer) {
  if (!buffer || buffer.length < 5) return false;
  return buffer.subarray(0, 5).toString("ascii") === "%PDF-";
}

function inferYearFromPath(relativePath) {
  const academicMatch = relativePath.match(/(20\d{2})\s*[-–]\s*(\d{2})/);
  if (academicMatch) {
    const startYear = Number(academicMatch[1]);
    return Number.isInteger(startYear) ? startYear + 1 : startYear;
  }
  const yearMatches = relativePath.match(/\b(20\d{2})\b/g);
  if (yearMatches?.length) {
    return Number(yearMatches[yearMatches.length - 1]);
  }
  return null;
}

function inferStreamFromPath(relativePath, sourceType) {
  const lower = relativePath.toLowerCase();
  if (lower.includes("answer key") || lower.includes("pqms")) return "Answer Key";
  if (lower.includes("basic") || lower.includes("430")) return "Basic";
  if (lower.includes("standard") || lower.includes("041") || lower.includes("30-")) return "Standard";
  if (lower.includes("sample paper") || lower.includes("-pq")) return "Sample Paper";
  if (sourceType === "question-bank") return "Question Bank";
  if (sourceType === "competency-bank") return "Competency Bank";
  return "General";
}

function inferPaperCode(fileName) {
  const codeMatch = fileName.match(/\b((?:30|430)[-_\s]?\d[-_\s]?\d|\d{3}[-_]\d[-_]\d|PQMS?\d?)\b/i);
  if (codeMatch) return codeMatch[1].replace(/\s+/g, "-").toUpperCase();
  return fileName.replace(/\.pdf$/i, "").slice(0, 48);
}

/**
 * Lists previous-year board papers, sample papers, and question banks already stored on the server.
 */
export async function listServerBoardPapers({ subject, year, stream, query } = {}) {
  const allCorpus = await scanLocalCorpusPdfs();

  const boardPapers = allCorpus
    .filter((file) => {
      const lower = file.relativePath.toLowerCase();
      return (
        BOARD_PAPER_SOURCE_TYPES.has(file.sourceType) ||
        lower.includes("previous-year-board-papers") ||
        lower.includes("question papers") ||
        lower.includes("previous year")
      );
    })
    .map((file) => {
      const inferredYear = inferYearFromPath(file.relativePath);
      const inferredStream = inferStreamFromPath(file.relativePath, file.sourceType);
      return {
        id: file.relativePath,
        source: "server-library",
        board: file.board,
        classLevel: file.classLevel,
        subject: file.subject,
        year: inferredYear,
        stream: inferredStream,
        sourceType: file.sourceType,
        paperCode: inferPaperCode(file.sourceFile),
        originalName: file.sourceFile,
        relativePath: file.relativePath,
        sizeBytes: file.sizeBytes,
        parsingStatus: "ready",
      };
    });

  const normalizedQuery = String(query || "").trim().toLowerCase();
  const filtered = boardPapers.filter((paper) => {
    if (subject && paper.subject.toLowerCase() !== String(subject).toLowerCase()) {
      return false;
    }
    if (year && Number(year) !== paper.year) {
      return false;
    }
    if (stream && stream !== "All" && paper.stream.toLowerCase() !== String(stream).toLowerCase()) {
      return false;
    }
    if (normalizedQuery) {
      const haystack = `${paper.originalName} ${paper.paperCode} ${paper.stream} ${paper.year || ""} ${paper.relativePath}`.toLowerCase();
      if (!haystack.includes(normalizedQuery)) return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    const yearDiff = (b.year || 0) - (a.year || 0);
    if (yearDiff !== 0) return yearDiff;
    return a.originalName.localeCompare(b.originalName);
  });

  const years = [...new Set(boardPapers.map((p) => p.year).filter(Boolean))].sort((a, b) => b - a);
  const streams = [...new Set(boardPapers.map((p) => p.stream))].sort();

  return {
    papers: filtered,
    total: filtered.length,
    totalInLibrary: boardPapers.length,
    availableYears: years,
    availableStreams: streams,
  };
}

/**
 * Extracts readable question snippets from a PDF buffer using pdf-parse.
 */
export async function extractQuestionsFromPdfBuffer(buffer, maxQuestions = 35) {
  if (!isValidPdfBuffer(buffer)) {
    return { status: "failed", questions: [], error: "File is not a valid PDF document." };
  }

  const parser = new PDFParse({ data: buffer });
  try {
    const result = await parser.getText();
    const pages = result.pages || [];
    const extracted = [];

    for (const page of pages) {
      const cleaned = String(page.text || "")
        .replace(/\r/g, "")
        .replace(/[ \t]{2,}/g, " ")
        .trim();

      if (cleaned.length < 30) continue;

      const lines = cleaned.split("\n").map((line) => line.trim()).filter(Boolean);
      let currentBlock = [];
      let currentNum = null;

      const flushBlock = () => {
        if (!currentBlock.length) return;
        const text = currentBlock.join(" ").replace(/\s+/g, " ").trim();
        if (text.length >= 25 && text.length <= 900) {
          extracted.push({
            questionNumber: String(currentNum || extracted.length + 1),
            text: text.slice(0, 420),
            pageNumber: page.num || 1,
            marks: 0,
            section: "",
          });
        }
        currentBlock = [];
      };

      for (const line of lines) {
        const qMatch = line.match(/^(?:Q\.?\s*)?(\d{1,2})\.\s+(.+)$/);
        if (qMatch) {
          flushBlock();
          currentNum = qMatch[1];
          currentBlock.push(qMatch[2]);
        } else if (currentBlock.length > 0 && currentBlock.join(" ").length < 380) {
          currentBlock.push(line);
        }
      }
      flushBlock();

      if (extracted.length >= maxQuestions) break;
    }

    if (extracted.length === 0) {
      const fallbackPages = pages
        .map((page) => ({
          num: page.num || 1,
          text: String(page.text || "").replace(/\s+/g, " ").trim(),
        }))
        .filter((page) => page.text.length >= 40)
        .slice(0, 6);

      for (let i = 0; i < fallbackPages.length; i += 1) {
        extracted.push({
          questionNumber: String(i + 1),
          text: fallbackPages[i].text.slice(0, 360),
          pageNumber: fallbackPages[i].num,
          marks: 0,
          section: "",
        });
      }
    }

    return {
      status: extracted.length > 0 ? "parsed" : "unsupported",
      questions: extracted.slice(0, maxQuestions),
      error:
        extracted.length > 0
          ? ""
          : "No selectable text found (this PDF may be a scanned image).",
    };
  } catch (error) {
    return {
      status: "failed",
      questions: [],
      error: error.message || "PDF text extraction failed.",
    };
  } finally {
    await parser.destroy().catch(() => {});
  }
}

/**
 * Extracts text snippets from a server-stored board paper PDF safely inside NCERT_DATA_ROOT.
 */
export async function extractServerBoardPaperSnippets(relativePath, maxQuestions = 15) {
  const { normalized, resolved } = resolveSafeCorpusPath(relativePath);
  const buffer = await fs.readFile(resolved);
  const parsed = await extractQuestionsFromPdfBuffer(buffer, maxQuestions);
  return {
    relativePath: normalized,
    sourceFile: path.basename(normalized),
    year: inferYearFromPath(normalized),
    stream: inferStreamFromPath(normalized, "board-paper"),
    ...parsed,
  };
}

export function parseJsonOrCsv(filePath, mimeType) {
  if (!["application/json", "text/csv", "text/plain"].includes(mimeType)) {
    return { status: "unsupported", questions: [], error: "Unsupported file format." };
  }

  return fs.readFile(filePath, "utf8").then((text) => {
    if (mimeType === "application/json") {
      try {
        const parsed = JSON.parse(text);
        const items = Array.isArray(parsed) ? parsed : parsed.questions || [];
        return {
          status: "parsed",
          questions: items.map((item, index) => ({
            questionNumber: String(item.questionNumber || index + 1),
            text: String(item.text || item.prompt || ""),
            marks: Number(item.marks || 0),
            section: String(item.section || ""),
            chapterNumber: item.chapterNumber ? Number(item.chapterNumber) : undefined,
          })),
          error: "",
        };
      } catch (error) {
        return { status: "failed", questions: [], error: error.message };
      }
    }

    const lines = text.split(/\r?\n/).filter((line) => line.trim());
    return {
      status: "parsed",
      questions: lines
        .slice(1)
        .filter(Boolean)
        .map((line, index) => {
          const [questionNumber, textValue, marks, section, chapterNumber] =
            line.split(",").map((value) => value.trim());
          return {
            questionNumber: questionNumber || String(index + 1),
            text: textValue || "",
            marks: Number(marks || 0),
            section: section || "",
            chapterNumber: chapterNumber ? Number(chapterNumber) : undefined,
          };
        }),
      error: "",
    };
  });
}
