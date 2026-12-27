import { all, create } from "mathjs";
import { env } from "../../config/env.js";
import { figureSpecSchema } from "../../validators/figureSpec.validator.js";
import { validateQuestionQuality } from "../../validators/questionQuality.validator.js";
import { cosineSimilarity } from "../retrieval.service.js";

// Restricted mathjs instance: disable import/createUnit/evaluate of unsafe symbols
const safeMath = create(all);
const limitedEvaluate = safeMath.evaluate;
safeMath.import(
  {
    import: () => {
      throw new Error("Function import is disabled.");
    },
    createUnit: () => {
      throw new Error("Function createUnit is disabled.");
    },
    evaluate: () => {
      throw new Error("Nested evaluate is disabled.");
    },
    parse: () => {
      throw new Error("Function parse is disabled.");
    },
  },
  { override: true },
);

/**
 * (b) mathjs numeric re-check.
 * Evaluates verification.expression and compares to verification.expected.
 */
export function verifyWithMathJs(verification) {
  if (!verification || typeof verification !== "object") {
    return {
      passed: false,
      reason: "Missing verification { expression, expected } object.",
    };
  }

  const expr = String(verification.expression || "").trim();
  const expectedNum = Number(verification.expected);

  if (!expr) {
    return { passed: false, reason: "verification.expression is empty." };
  }
  if (!Number.isFinite(expectedNum)) {
    return { passed: false, reason: "verification.expected must be a finite number." };
  }
  if (expr.length > 240) {
    return { passed: false, reason: "verification.expression exceeds 240 characters." };
  }

  try {
    const rawResult = limitedEvaluate(expr, {});
    const actualNum = typeof rawResult === "number" ? rawResult : Number(rawResult);
    if (!Number.isFinite(actualNum)) {
      return {
        passed: false,
        expression: expr,
        expected: expectedNum,
        reason: `Expression "${expr}" did not evaluate to a finite number.`,
      };
    }

    const absDiff = Math.abs(actualNum - expectedNum);
    const tol = Math.max(1e-3, Math.abs(expectedNum) * 1e-3);
    const passed = absDiff <= tol;

    return {
      passed,
      expression: expr,
      expected: expectedNum,
      actual: Number(actualNum.toFixed(6)),
      reason: passed
        ? ""
        : `mathjs mismatch: "${expr}" evaluated to ${actualNum}, expected ${expectedNum}.`,
    };
  } catch (error) {
    return {
      passed: false,
      expression: expr,
      expected: expectedNum,
      reason: `mathjs evaluation error: ${error.message}`,
    };
  }
}

/**
 * Normalizes an answer string for robust comparison between generator and independent solver.
 */
function normalizeAnswerToken(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/\$|\\text\{[^}]*\}|\\,|\\;|\\left|\\right/g, "")
    .replace(/[^a-z0-9./-]/g, "")
    .trim();
}

/**
 * Compares the independent solver's answer against the generated question's answerKey.
 */
export function compareIndependentAnswer(question, solverOutput) {
  if (!solverOutput || typeof solverOutput !== "object") {
    return { passed: false, reason: "Independent solver returned empty output." };
  }

  const expectedKey = String(question.answerKey || "").trim();
  const solvedKey = String(solverOutput.answerKey || "").trim();

  if (question.type === "mcq" || question.type === "assertion_reason") {
    const expLetter = expectedKey.toUpperCase().replace(/[^A-D]/g, "").slice(0, 1);
    const gotLetter = solvedKey.toUpperCase().replace(/[^A-D]/g, "").slice(0, 1);
    const passed = Boolean(expLetter && gotLetter && expLetter === gotLetter);
    return {
      passed,
      expected: expLetter,
      independentAnswer: gotLetter,
      reason: passed
        ? ""
        : `Independent solver answered (${gotLetter || "?"}) while generated answerKey is (${expLetter || "?"}).`,
    };
  }

  // Numeric comparison when both have numeric values
  const expNum = Number(question.verification?.expected);
  const gotNum = Number(solverOutput.numericAnswer);
  if (Number.isFinite(expNum) && Number.isFinite(gotNum)) {
    const tol = Math.max(1e-2, Math.abs(expNum) * 1e-2);
    if (Math.abs(expNum - gotNum) <= tol) {
      return {
        passed: true,
        expected: expectedKey,
        independentAnswer: solvedKey || String(gotNum),
        reason: "",
      };
    }
  }

  // Normalized textual fallback
  const normExp = normalizeAnswerToken(expectedKey);
  const normGot = normalizeAnswerToken(solvedKey);
  const passed =
    Boolean(normExp && normGot) &&
    (normExp === normGot || normExp.includes(normGot) || normGot.includes(normExp));

  return {
    passed,
    expected: expectedKey,
    independentAnswer: solvedKey,
    reason: passed
      ? ""
      : `Independent solver answer "${solvedKey}" did not match "${expectedKey}".`,
  };
}

/**
 * (d) Near-duplicate detection by cosine similarity against existing question embeddings.
 */
export function findNearDuplicate(
  candidateEmbedding,
  existingQuestions,
  threshold = env.DUPLICATE_SIMILARITY_THRESHOLD,
) {
  if (!Array.isArray(candidateEmbedding) || candidateEmbedding.length === 0) {
    return {
      passed: true,
      maxSimilarity: 0,
      matchedQuestionId: null,
      threshold,
      reason: "",
    };
  }

  let maxSim = 0;
  let matchedId = null;

  for (const existing of existingQuestions || []) {
    if (
      !Array.isArray(existing.embedding) ||
      existing.embedding.length !== candidateEmbedding.length
    ) {
      continue;
    }
    const sim = cosineSimilarity(candidateEmbedding, existing.embedding);
    if (sim > maxSim) {
      maxSim = sim;
      matchedId = existing._id ? String(existing._id) : "batch-item";
    }
  }

  const passed = maxSim < threshold;
  return {
    passed,
    maxSimilarity: Number(maxSim.toFixed(4)),
    matchedQuestionId: matchedId,
    threshold,
    reason: passed
      ? ""
      : `Near-duplicate detected (cosine similarity ${maxSim.toFixed(3)} >= ${threshold} with ${matchedId}).`,
  };
}

/**
 * (e) Validates all figureSpec fields on a question against the shared Zod schema.
 */
export function validateFiguresOnQuestion(question) {
  const errors = [];
  const check = (spec, label) => {
    if (!spec) return;
    const parsed = figureSpecSchema.safeParse(spec);
    if (!parsed.success) {
      const msg = parsed.error.issues
        .map((i) => `${i.path.join(".") || label}: ${i.message}`)
        .join("; ");
      errors.push(`${label}: ${msg}`);
    }
  };

  check(question?.figureSpec, "figureSpec");
  check(question?.alternative?.figureSpec, "alternative.figureSpec");
  check(question?.caseStudy?.figureSpec, "caseStudy.figureSpec");

  return {
    passed: errors.length === 0,
    errors,
    reason: errors.join("; "),
  };
}

/**
 * (a) Quality gate wrapper returning consistent validator shape.
 */
export function runQualityGateCheck(question) {
  const res = validateQuestionQuality(question);
  return {
    passed: res.valid,
    errors: res.errors,
    reason: res.errors.join("; "),
  };
}

/**
 * (f) Chapter-consistency validator:
 * Searches the entire corpus with the generated stem embedding and rejects with
 * reason "chapter_mismatch" unless the nearest chunk belongs to expectedChapterNo
 * and has similarity >= threshold.
 */
export async function checkChapterConsistency(
  candidateEmbedding,
  expectedChapterNo,
  searchWholeCorpusFn,
  threshold = env.CHAPTER_CONSISTENCY_THRESHOLD,
) {
  if (!Array.isArray(candidateEmbedding) || candidateEmbedding.length === 0) {
    return {
      passed: false,
      code: "chapter_mismatch",
      expectedChapterNo,
      nearestChapterNo: null,
      similarity: 0,
      threshold,
      reason: "chapter_mismatch: missing stem embedding for chapter consistency check.",
    };
  }

  const { results = [] } = await searchWholeCorpusFn(candidateEmbedding, {
    chapterNo: null,
    topK: 1,
  });

  if (results.length === 0) {
    return {
      passed: true,
      skipped: true,
      expectedChapterNo,
      nearestChapterNo: null,
      similarity: 0,
      threshold,
      reason: "",
    };
  }

  const nearest = results[0];
  const sameChapter = Number(nearest.chapterNo) === Number(expectedChapterNo);
  const aboveThreshold = Number(nearest.score || 0) >= threshold;
  const passed = sameChapter && aboveThreshold;

  return {
    passed,
    code: passed ? "" : "chapter_mismatch",
    expectedChapterNo: Number(expectedChapterNo),
    nearestChapterNo: nearest.chapterNo ?? null,
    similarity: Number(Number(nearest.score || 0).toFixed(4)),
    threshold,
    reason: passed
      ? ""
      : `chapter_mismatch (nearest chunk is Ch.${nearest.chapterNo ?? "?"} with similarity ${Number(nearest.score || 0).toFixed(3)}, expected Ch.${expectedChapterNo} >= ${threshold})`,
  };
}
