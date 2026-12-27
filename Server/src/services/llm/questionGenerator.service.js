import { GoogleGenAI, Type } from "@google/genai";
import { env } from "../../config/env.js";
import Chunk from "../../models/Chunk.model.js";
import Question from "../../models/Question.model.js";
import Topic from "../../models/Topic.model.js";
import { buildQuestionPrompt, PROMPT_VERSION } from "../../prompts/index.js";
import { writeAudit } from "../audit/audit.service.js";
import { embedDocumentsInBatches } from "../embedding.service.js";
import { search as searchKnowledge, searchByVector } from "../retrieval.service.js";
import {
  checkChapterConsistency,
  compareIndependentAnswer,
  findNearDuplicate,
  runQualityGateCheck,
  validateFiguresOnQuestion,
  verifyWithMathJs,
} from "./questionValidators.service.js";

// Tracks recently used chunk IDs per topicId to encourage retrieval diversity across batches.
const RECENT_CHUNKS_BY_TOPIC = new Map();
const MAX_RECENT_PER_TOPIC = 12;

function getRecentChunkIds(topicId) {
  return RECENT_CHUNKS_BY_TOPIC.get(String(topicId)) || [];
}

function recordUsedChunkIds(topicId, chunkIds) {
  const key = String(topicId);
  const prev = RECENT_CHUNKS_BY_TOPIC.get(key) || [];
  const merged = [...new Set([...chunkIds.map(String), ...prev])].slice(0, MAX_RECENT_PER_TOPIC);
  RECENT_CHUNKS_BY_TOPIC.set(key, merged);
}

let cachedGenAI = null;

function getGenAI() {
  if (!env.GEMINI_API_KEY) {
    const error = new Error(
      "GEMINI_API_KEY is not configured. Set it in Server/.env to generate questions.",
    );
    error.statusCode = 503;
    throw error;
  }
  if (!cachedGenAI) {
    cachedGenAI = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  }
  return cachedGenAI;
}

const figureSpecResponseSchema = {
  type: Type.OBJECT,
  nullable: true,
  properties: {
    type: { type: Type.STRING },
    paramsJson: {
      type: Type.STRING,
      description: "JSON-encoded params object matching the shared figureSpec schema.",
    },
  },
  required: ["type", "paramsJson"],
};

function buildGeneratedQuestionsResponseSchema() {
  return {
    type: Type.OBJECT,
    properties: {
      questions: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            stem: { type: Type.STRING },
            options: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  key: { type: Type.STRING },
                  text: { type: Type.STRING },
                },
                required: ["key", "text"],
              },
            },
            answerKey: { type: Type.STRING },
            solutionSteps: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            markingScheme: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  step: { type: Type.STRING },
                  marks: { type: Type.NUMBER },
                },
                required: ["step", "marks"],
              },
            },
            assertion: { type: Type.STRING, nullable: true },
            reason: { type: Type.STRING, nullable: true },
            figureSpec: figureSpecResponseSchema,
            caseStudy: {
              type: Type.OBJECT,
              nullable: true,
              properties: {
                passage: { type: Type.STRING },
                figureSpec: figureSpecResponseSchema,
                subParts: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      label: { type: Type.STRING },
                      text: { type: Type.STRING },
                      marks: { type: Type.INTEGER },
                      answerKey: { type: Type.STRING },
                      solutionSteps: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                      alternative: {
                        type: Type.OBJECT,
                        nullable: true,
                        properties: {
                          text: { type: Type.STRING },
                          answerKey: { type: Type.STRING },
                          solutionSteps: {
                            type: Type.ARRAY,
                            items: { type: Type.STRING },
                          },
                        },
                        required: ["text", "answerKey", "solutionSteps"],
                      },
                    },
                    required: ["label", "text", "marks", "answerKey", "solutionSteps"],
                  },
                },
              },
              required: ["passage", "subParts"],
            },
            alternative: {
              type: Type.OBJECT,
              nullable: true,
              properties: {
                stem: { type: Type.STRING },
                answerKey: { type: Type.STRING },
                solutionSteps: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                figureSpec: figureSpecResponseSchema,
              },
              required: ["stem", "answerKey", "solutionSteps"],
            },
            difficulty: { type: Type.STRING },
            competencyTag: { type: Type.STRING },
            verification: {
              type: Type.OBJECT,
              properties: {
                expression: { type: Type.STRING },
                expected: { type: Type.NUMBER },
              },
              required: ["expression", "expected"],
            },
          },
          required: [
            "stem",
            "answerKey",
            "solutionSteps",
            "markingScheme",
            "verification",
          ],
        },
      },
    },
    required: ["questions"],
  };
}

const independentSolveResponseSchema = {
  type: Type.OBJECT,
  properties: {
    answerKey: {
      type: Type.STRING,
      description: "Final answer (single letter A/B/C/D for MCQ or Assertion-Reason, otherwise concise final answer).",
    },
    numericAnswer: {
      type: Type.NUMBER,
      nullable: true,
      description: "Final numeric value if the question has a numeric answer, otherwise null.",
    },
  },
  required: ["answerKey"],
};

function parseFigureSpecFromModel(rawSpec) {
  if (!rawSpec || !rawSpec.type) return undefined;
  let params = {};
  if (typeof rawSpec.paramsJson === "string" && rawSpec.paramsJson.trim()) {
    try {
      params = JSON.parse(rawSpec.paramsJson);
    } catch {
      return { type: rawSpec.type, params: { __invalidJson: rawSpec.paramsJson } };
    }
  } else if (rawSpec.params && typeof rawSpec.params === "object") {
    params = rawSpec.params;
  }
  return { type: rawSpec.type, params };
}

function normalizeModelQuestion(raw, { topic, type, marks, bloomLevel, competencyBased }) {
  const figureSpec = parseFigureSpecFromModel(raw.figureSpec);
  const alternative = raw.alternative?.stem
    ? {
        stem: String(raw.alternative.stem).trim(),
        answerKey: String(raw.alternative.answerKey || "").trim(),
        solutionSteps: Array.isArray(raw.alternative.solutionSteps)
          ? raw.alternative.solutionSteps.map(String)
          : [],
        figureSpec: parseFigureSpecFromModel(raw.alternative.figureSpec),
      }
    : undefined;

  const caseStudy =
    type === "case" && raw.caseStudy?.passage
      ? {
          passage: String(raw.caseStudy.passage).trim(),
          figureSpec: parseFigureSpecFromModel(raw.caseStudy.figureSpec),
          subParts: Array.isArray(raw.caseStudy.subParts)
            ? raw.caseStudy.subParts.map((part) => ({
                label: String(part.label || "").trim(),
                text: String(part.text || "").trim(),
                marks: Number(part.marks || 1),
                answerKey: String(part.answerKey || "").trim(),
                solutionSteps: Array.isArray(part.solutionSteps)
                  ? part.solutionSteps.map(String)
                  : [],
                alternative: part.alternative?.text
                  ? {
                      text: String(part.alternative.text).trim(),
                      answerKey: String(part.alternative.answerKey || "").trim(),
                      solutionSteps: Array.isArray(part.alternative.solutionSteps)
                        ? part.alternative.solutionSteps.map(String)
                        : [],
                    }
                  : undefined,
              }))
            : [],
        }
      : undefined;

  const stem =
    String(raw.stem || "").trim() ||
    (type === "assertion_reason" && raw.assertion && raw.reason
      ? `Assertion (A): ${raw.assertion}\nReason (R): ${raw.reason}`
      : caseStudy?.passage || "");

  const options =
    type === "mcq" && Array.isArray(raw.options)
      ? raw.options.map((o) => ({
          key: String(o.key || "").trim().toUpperCase(),
          text: String(o.text || "").trim(),
        }))
      : [];

  return {
    topicId: topic._id,
    type,
    stem,
    text: stem,
    options,
    answerKey: String(raw.answerKey || "").trim(),
    answer: String(raw.answerKey || "").trim(),
    solutionSteps: Array.isArray(raw.solutionSteps) ? raw.solutionSteps.map(String) : [],
    markingScheme: Array.isArray(raw.markingScheme)
      ? raw.markingScheme.map((m) => ({
          step: String(m.step || "").trim(),
          marks: Number(m.marks || 0),
        }))
      : [],
    figureSpec,
    assertion: raw.assertion ? String(raw.assertion).trim() : undefined,
    reason: raw.reason ? String(raw.reason).trim() : undefined,
    caseStudy,
    alternative,
    marks: Number(marks),
    competencyBased: Boolean(competencyBased || type === "case"),
    bloomLevel,
    competencyTag: String(raw.competencyTag || topic.competencyTag || "Conceptual Understanding").trim(),
    difficulty: ["easy", "medium", "hard"].includes(raw.difficulty) ? raw.difficulty : "medium",
    chapterNo: topic.chapterNo,
    unit: topic.unit,
    source: "ai",
    verification: raw.verification
      ? {
          expression: String(raw.verification.expression || "").trim(),
          expected: Number(raw.verification.expected),
        }
      : undefined,
  };
}

async function solveIndependentlyWithGemini(ai, model, question) {
  const parts = [`Solve this CBSE Class X Mathematics (${question.type}) question independently.`];
  if (question.type === "assertion_reason") {
    parts.push(`Assertion (A): ${question.assertion || ""}`);
    parts.push(`Reason (R): ${question.reason || ""}`);
    parts.push(
      "Choose (A) both true & R explains A, (B) both true & R does not explain A, (C) A true R false, or (D) A false R true.",
    );
  } else if (question.type === "case" && question.caseStudy) {
    parts.push(`Passage: ${question.caseStudy.passage}`);
    for (const sp of question.caseStudy.subParts || []) {
      parts.push(`(${sp.label}) [${sp.marks}m] ${sp.text}`);
    }
    parts.push("Return the concise answerKey and the numericAnswer for sub-part (iii).");
  } else {
    parts.push(`Question: ${question.stem}`);
    if (question.options?.length) {
      parts.push(
        "Options:\n" + question.options.map((o) => `(${o.key}) ${o.text}`).join("\n"),
      );
      parts.push("Return only the single letter A, B, C, or D in answerKey.");
    }
  }

  const response = await ai.models.generateContent({
    model,
    contents: parts.join("\n"),
    config: {
      systemInstruction:
        "You are an independent CBSE Class X Mathematics verifier. Solve the problem from scratch without guessing. Return valid JSON matching the schema.",
      responseMimeType: "application/json",
      responseSchema: independentSolveResponseSchema,
      temperature: 0.1,
    },
  });

  return JSON.parse(response.text || "{}");
}

async function retrieveTopicChunks(chapterNo, topic, batchUsedChunkIds) {
  const query = `${topic.chapter}: ${topic.topic}. ${topic.learningOutcome || ""}`.slice(0, 280);
  const excludeIds = [...new Set([...batchUsedChunkIds, ...getRecentChunkIds(topic._id)])];

  try {
    let retrieved = await searchKnowledge(query, {
      chapterNo,
      topK: 3,
      excludeIds,
    });
    // If exclusion filtered out all chunks on a tiny corpus, retry without exclusion
    if (retrieved.results.length === 0 && excludeIds.length > 0) {
      retrieved = await searchKnowledge(query, { chapterNo, topK: 3 });
    }
    if (retrieved.results.length > 0) {
      const usedIds = retrieved.results.map((c) => c.id).filter(Boolean);
      for (const id of usedIds) batchUsedChunkIds.add(id);
      recordUsedChunkIds(topic._id, usedIds);
      return { chunks: retrieved.results, retrievalPath: retrieved.retrievalPath };
    }
  } catch (error) {
    console.warn(`[generate] Vector retrieval fallback for Ch.${chapterNo}: ${error.message}`);
  }

  const fallbackDocs = await Chunk.find({ chapterNo })
    .limit(3)
    .lean();

  return {
    chunks: fallbackDocs.map((doc) => ({
      id: String(doc._id),
      chapterNo: doc.chapterNo,
      chapter: doc.chapter || doc.chapterTitle || topic.chapter,
      heading: doc.heading || "",
      text: doc.text || doc.content || "",
    })),
    retrievalPath: "chapter-db-fallback",
  };
}

/**
 * Generates up to 5 CBSE Class X Mathematics questions via per-topic RAG + Gemini structured output,
 * runs all 6 validators (including chapter_mismatch) before saving, persists passing items as
 * "draft" and failing items as "rejected", and writes an AuditLog entry per generated question.
 */
export async function generateRagQuestions({
  chapterNo,
  topicId,
  type,
  marks,
  bloomLevel,
  competencyBased = false,
  count = 1,
  actor = "dev-user",
}) {
  const ai = getGenAI();
  const model = env.GEMINI_MODEL;

  const chapterTopics = await Topic.find({
    subject: "Mathematics",
    chapterNo: Number(chapterNo),
  })
    .sort({ topicKey: 1 })
    .lean();

  if (chapterTopics.length === 0) {
    const error = new Error(`No Topics found for Chapter ${chapterNo}. Run seed first.`);
    error.statusCode = 404;
    throw error;
  }

  let selectedTopics = chapterTopics;
  if (topicId) {
    const match = chapterTopics.find((t) => String(t._id) === String(topicId));
    if (!match) {
      const error = new Error(
        `topicId "${topicId}" does not belong to Chapter ${chapterNo}.`,
      );
      error.statusCode = 400;
      throw error;
    }
    selectedTopics = [match];
  }

  const batchUsedChunkIds = new Set();
  const normalizedItems = [];
  let lastRetrievalPath = "chapter-db-fallback";
  let totalRetrievedChunks = 0;

  // Rotate evenly across the chapter's topics (or target the single requested topicId)
  for (let slot = 0; slot < count; slot += 1) {
    const topic = selectedTopics[slot % selectedTopics.length];
    const { chunks, retrievalPath } = await retrieveTopicChunks(
      chapterNo,
      topic,
      batchUsedChunkIds,
    );
    lastRetrievalPath = retrievalPath;
    totalRetrievedChunks += chunks.length;

    const { systemInstruction, userPrompt } = buildQuestionPrompt(type, {
      chapterNo,
      chapterTitle: `${topic.chapter} — Subtopic: ${topic.topic}`,
      marks,
      bloomLevel,
      competencyBased,
      count: 1,
      chunks,
    });

    const generationResponse = await ai.models.generateContent({
      model,
      contents: userPrompt,
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: buildGeneratedQuestionsResponseSchema(),
        temperature: 0.4,
      },
    });

    let parsedPayload;
    try {
      parsedPayload = JSON.parse(generationResponse.text || "{}");
    } catch (error) {
      const err = new Error(`Gemini returned non-JSON output: ${error.message}`);
      err.statusCode = 502;
      throw err;
    }

    const rawItem = Array.isArray(parsedPayload.questions) ? parsedPayload.questions[0] : null;
    if (rawItem) {
      normalizedItems.push({
        item: normalizeModelQuestion(rawItem, { topic, type, marks, bloomLevel, competencyBased }),
        topic,
        retrievedCount: chunks.length,
        retrievalPath,
      });
    }
  }

  // Embed generated items for near-duplicate check AND chapter-consistency check
  let embeddings = normalizedItems.map(() => []);
  try {
    if (normalizedItems.length > 0) {
      embeddings = await embedDocumentsInBatches(
        normalizedItems.map(({ item, topic }) => ({
          title: `${topic.chapter} (${item.type})`,
          text: item.caseStudy?.passage
            ? `${item.caseStudy.passage}\n${(item.caseStudy.subParts || []).map((p) => p.text).join(" ")}`
            : item.stem,
        })),
      );
    }
  } catch (error) {
    console.warn(`[generate] Embedding for validation skipped: ${error.message}`);
  }

  const existingWithEmbeddings = await Question.find({
    chapterNo: Number(chapterNo),
    embedding: { $exists: true, $type: "array", $ne: [] },
  })
    .select("_id embedding")
    .lean();

  const savedQuestions = [];
  const batchEmbeddings = [...existingWithEmbeddings];

  for (let i = 0; i < normalizedItems.length; i += 1) {
    const { item: candidate, topic, retrievedCount, retrievalPath } = normalizedItems[i];
    const candidateEmbedding = embeddings[i] || [];
    const generatedAt = new Date();

    // (a) Quality Gate
    const qualityGate = runQualityGateCheck(candidate);

    // (b) mathjs Numeric Re-check
    const mathjsCheck = verifyWithMathJs(candidate.verification);

    // (c) Second Independent Gemini Solve
    let independentSolve;
    try {
      const solved = await solveIndependentlyWithGemini(ai, model, candidate);
      independentSolve = compareIndependentAnswer(candidate, solved);
    } catch (error) {
      independentSolve = {
        passed: false,
        reason: `Independent verification call failed: ${error.message}`,
      };
    }

    // (d) Near-Duplicate Detection
    const duplicateCheck = findNearDuplicate(
      candidateEmbedding,
      batchEmbeddings,
      env.DUPLICATE_SIMILARITY_THRESHOLD,
    );

    // (e) Shared Zod Figure Schema
    const figureCheck = validateFiguresOnQuestion(candidate);

    // (f) Chapter-Consistency Check (whole-corpus nearest chunk)
    let chapterConsistency;
    try {
      chapterConsistency = await checkChapterConsistency(
        candidateEmbedding,
        topic.chapterNo,
        searchByVector,
        env.CHAPTER_CONSISTENCY_THRESHOLD,
      );
    } catch (error) {
      chapterConsistency = {
        passed: false,
        code: "chapter_mismatch",
        reason: `chapter_mismatch: ${error.message}`,
      };
    }

    const validatorReport = {
      qualityGate,
      mathjs: mathjsCheck,
      independentSolve,
      duplicateCheck,
      figureSchema: figureCheck,
      chapterConsistency,
    };

    const failureReasons = [];
    if (!qualityGate.passed) failureReasons.push(`Quality gate: ${qualityGate.reason}`);
    if (!mathjsCheck.passed) failureReasons.push(`mathjs: ${mathjsCheck.reason}`);
    if (!independentSolve.passed) failureReasons.push(`Independent solve: ${independentSolve.reason}`);
    if (!duplicateCheck.passed) failureReasons.push(`Duplicate: ${duplicateCheck.reason}`);
    if (!figureCheck.passed) failureReasons.push(`Figure schema: ${figureCheck.reason}`);
    if (!chapterConsistency.passed) failureReasons.push(chapterConsistency.reason || "chapter_mismatch");

    const status = failureReasons.length === 0 ? "draft" : "rejected";
    const rejectionReason = failureReasons.join(" | ");

    const saved = await Question.create({
      ...candidate,
      status,
      rejectionReason,
      validationErrors: failureReasons,
      validatorReport,
      embedding: candidateEmbedding.length > 0 ? candidateEmbedding : undefined,
      generationMeta: {
        model,
        promptVersion: PROMPT_VERSION,
        generatedAt,
      },
    });
    if (candidateEmbedding.length > 0) {
      batchEmbeddings.push({ _id: saved._id, embedding: candidateEmbedding });
    }

    await writeAudit({
      action: "question.generate",
      entityType: "question",
      entityId: String(saved._id),
      actor,
      metadata: {
        model,
        promptVersion: PROMPT_VERSION,
        chapterNo: topic.chapterNo,
        topicId: String(topic._id),
        topicKey: topic.topicKey,
        type,
        marks,
        status,
        retrievalPath,
        retrievedChunks: retrievedCount,
        validators: validatorReport,
        generatedAt: generatedAt.toISOString(),
      },
    });

    const populated = await Question.findById(saved._id)
      .populate("topicId", "topicKey chapterNo chapter topic unit bloomsFocus")
      .lean();

    savedQuestions.push(populated);
  }

  return {
    model,
    promptVersion: PROMPT_VERSION,
    retrievalPath: lastRetrievalPath,
    retrievedChunksCount: totalRetrievedChunks,
    generatedCount: savedQuestions.length,
    draftCount: savedQuestions.filter((q) => q.status === "draft").length,
    rejectedCount: savedQuestions.filter((q) => q.status === "rejected").length,
    questions: savedQuestions,
  };
}
