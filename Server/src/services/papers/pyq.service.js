import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const PYQ_DATA_ROOT = path.resolve(
  fileURLToPath(new URL("../../../../data/pyqs", import.meta.url)),
);

export async function ensurePyqDirectory() {
  await fs.mkdir(PYQ_DATA_ROOT, { recursive: true });
  return PYQ_DATA_ROOT;
}

export function parseJsonOrCsv(filePath, mimeType) {
  // PDF/OCR extraction is intentionally a TODO; JSON/CSV can seed structured data now.
  if (!["application/json", "text/csv", "text/plain"].includes(mimeType)) {
    return { status: "unsupported", questions: [], error: "PDF OCR/CSV parser needs integration." };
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
      questions: lines.slice(1).filter(Boolean).map((line, index) => {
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
