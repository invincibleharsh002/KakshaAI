import assert from "node:assert/strict";
import test from "node:test";
import { chunkMarkdownDocument } from "../../src/ingest/chunker.js";
import { cosineSimilarity } from "../../src/services/retrieval.service.js";
import { knowledgeSearchSchema } from "../../src/validators/knowledge.validator.js";

test("chunkMarkdownDocument splits by headings and preserves inline and display LaTeX blocks", () => {
  const repeatedSentence =
    "Consider the quadratic equation $ax^2 + bx + c = 0$ where $a \\neq 0$ and the discriminant $D = b^2 - 4ac$ determines the roots. ";
  const displayFormula = "$$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$$";
  const markdown = [
    "# Chapter 4: Quadratic Equations",
    "",
    "## 4.1 Overview",
    repeatedSentence.repeat(18),
    "",
    displayFormula,
    "",
    repeatedSentence.repeat(12),
    "",
    "## 4.2 Nature of Roots",
    "If $D > 0$, there are two distinct real roots. If $D = 0$, the roots are equal.",
  ].join("\n");

  const { chapterTitle, chunks } = chunkMarkdownDocument(markdown, {
    minWords: 200,
    targetWords: 260,
    maxWords: 360,
    overlapWords: 30,
  });

  assert.equal(chapterTitle, "Chapter 4: Quadratic Equations");
  assert.ok(chunks.length >= 2, "Expected multiple chunks");

  for (const chunk of chunks) {
    // Verify no unmatched $$ or $ delimiters (every LaTeX block stays intact)
    const displayMatches = chunk.text.match(/\$\$/g) || [];
    assert.equal(
      displayMatches.length % 2,
      0,
      `Unbalanced $$ delimiter in chunk: ${chunk.text.slice(0, 80)}`,
    );
    const strippedDisplay = chunk.text.replace(/\$\$[\s\S]+?\$\$/g, "");
    const inlineMatches = strippedDisplay.match(/(?<!\\)\$/g) || [];
    assert.equal(
      inlineMatches.length % 2,
      0,
      `Unbalanced $ delimiter in chunk: ${chunk.text.slice(0, 80)}`,
    );
    assert.ok(chunk.tokenCount > 0);
  }

  assert.ok(
    chunks.some((c) => c.text.includes(displayFormula)),
    "Display formula must remain completely intact inside a chunk",
  );
  assert.ok(
    chunks.some((c) => c.heading === "4.2 Nature of Roots"),
    "Headings must be preserved on chunks",
  );
});

test("cosineSimilarity handles identical, orthogonal, opposite, and mismatched vectors", () => {
  assert.ok(Math.abs(cosineSimilarity([1, 0, 0], [1, 0, 0]) - 1) < 1e-9);
  assert.ok(Math.abs(cosineSimilarity([1, 0], [0, 1]) - 0) < 1e-9);
  assert.ok(Math.abs(cosineSimilarity([1, 0], [-1, 0]) - -1) < 1e-9);
  assert.equal(cosineSimilarity([1, 2], [1, 2, 3]), 0);
  assert.equal(cosineSimilarity([], []), 0);
});

test("knowledgeSearchSchema validates untrusted input and enforces max 300 chars", () => {
  const ok = knowledgeSearchSchema.safeParse({
    query: "  quadratic\u0000 formula  $x = \\frac{-b}{2a}$ \n ",
    chapterNo: 4,
    topK: 5,
  });
  assert.equal(ok.success, true);
  assert.equal(ok.data.query, "quadratic formula $x = \\frac{-b}{2a}$");
  assert.equal(ok.data.chapterNo, 4);
  assert.equal(ok.data.topK, 5);

  const tooLong = knowledgeSearchSchema.safeParse({
    query: "a".repeat(301),
  });
  assert.equal(tooLong.success, false);

  const empty = knowledgeSearchSchema.safeParse({
    query: "   \u0007  ",
  });
  assert.equal(empty.success, false);

  const extraKey = knowledgeSearchSchema.safeParse({
    query: "roots",
    $where: "malicious",
  });
  assert.equal(extraKey.success, false);
});
