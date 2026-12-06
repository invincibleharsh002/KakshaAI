import assert from "node:assert/strict";
import test from "node:test";
import {
  extractPdfChunks,
  resolveSafeCorpusPath,
  scanLocalCorpusPdfs,
} from "../../src/services/rag/pdfChunker.service.js";

test("resolveSafeCorpusPath rejects path traversal and non-PDF paths", () => {
  assert.throws(() => resolveSafeCorpusPath("../.env"), /Invalid corpus file path/);
  assert.throws(() => resolveSafeCorpusPath("Class-10-maths-ncert/jemh1cc.jpg"), /Only PDF/);
  const valid = resolveSafeCorpusPath("Class-10-maths-ncert/jemh104.pdf");
  assert.equal(valid.normalized, "Class-10-maths-ncert/jemh104.pdf");
});

test("scanLocalCorpusPdfs discovers NCERT chapter and competency PDFs", async () => {
  const files = await scanLocalCorpusPdfs();
  assert.ok(files.length >= 16, `Expected >= 16 PDFs, found ${files.length}`);
  const ch4 = files.find((f) => f.sourceFile === "jemh104.pdf");
  assert.ok(ch4, "Expected jemh104.pdf (Quadratic Equations) in corpus");
  assert.equal(ch4.chapterNumber, 4);
  assert.equal(ch4.chapterTitle, "Quadratic Equations");
});

test("extractPdfChunks extracts structured chunks from Chapter 4 PDF", async () => {
  const extracted = await extractPdfChunks("Class-10-maths-ncert/jemh104.pdf");
  assert.ok(extracted.totalPages > 10);
  assert.ok(extracted.chunks.length > 10);
  assert.equal(extracted.metadata.chapterNumber, 4);
  assert.ok(extracted.chunks[0].wordCount > 5);
  assert.ok(extracted.chunks[0].pageNumber >= 1);
});
