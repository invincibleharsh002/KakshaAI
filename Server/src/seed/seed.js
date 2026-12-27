import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import Question from "../models/Question.model.js";
import Topic from "../models/Topic.model.js";
import { validateQuestionQuality } from "../validators/questionQuality.validator.js";
import { CURRICULUM_TOPICS, SEED_QUESTIONS } from "./curriculum.js";

/**
 * Picks the best-matching subtopic Topic document for a question within its chapter.
 * Uses explicit topicKey first, then token overlap against topic + learningOutcome.
 */
export function resolveBestTopicForQuestion(question, topicsInChapter) {
  if (!Array.isArray(topicsInChapter) || topicsInChapter.length === 0) return null;
  if (question.topicKey) {
    const exact = topicsInChapter.find((t) => t.topicKey === question.topicKey);
    if (exact) return exact;
  }

  const haystack = [
    question.stem,
    question.text,
    question.assertion,
    question.reason,
    question.caseStudy?.passage,
    question.competencyTag,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  let best = topicsInChapter[0];
  let bestScore = -1;
  for (const t of topicsInChapter) {
    const words = `${t.topic} ${t.learningOutcome}`
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 4);
    let score = 0;
    for (const w of new Set(words)) {
      if (haystack.includes(w)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      best = t;
    }
  }
  return best;
}

async function auditExistingSeedQuestions(topicsByChapter) {
  const existingSeeds = await Question.find({ source: "seed" });
  const invalidExisting = [];
  let migratedLinks = 0;

  for (const doc of existingSeeds) {
    const chapterTopics = topicsByChapter.get(doc.chapterNo) || [];
    const bestTopic = resolveBestTopicForQuestion(doc, chapterTopics);
    let modified = false;

    if (bestTopic && String(doc.topicId) !== String(bestTopic._id)) {
      doc.topicId = bestTopic._id;
      doc.chapterNo = bestTopic.chapterNo;
      doc.unit = bestTopic.unit;
      modified = true;
      migratedLinks += 1;
    }

    const quality = validateQuestionQuality(doc.toObject());
    if (!quality.valid) {
      doc.status = "invalid";
      doc.validationErrors = quality.errors;
      modified = true;
      invalidExisting.push({
        id: String(doc._id),
        chapterNo: doc.chapterNo ?? "?",
        type: doc.type,
        preview: String(doc.stem || doc.text || "").slice(0, 70),
        errors: quality.errors,
      });
    }

    if (modified) {
      await doc.save();
    }
  }

  return { invalidExisting, migratedLinks };
}

async function seed() {
  await connectDB();

  let topicsCreated = 0;
  let topicsUpdated = 0;
  const topicByKey = new Map();
  const topicsByChapter = new Map();

  for (const item of CURRICULUM_TOPICS) {
    const updated = await Topic.findOneAndUpdate(
      { topicKey: item.topicKey },
      {
        $set: {
          topicKey: item.topicKey,
          board: "CBSE",
          classLevel: "Class 10",
          subject: "Mathematics",
          chapterNo: item.chapterNo,
          chapter: item.chapter,
          topic: item.topic,
          unit: item.unit,
          learningOutcome: item.learningOutcome,
          competencyTag: item.competencyTag,
          weightage: item.weightage,
          bloomsFocus: item.bloomsFocus,
          ncertSourceFile: item.ncertSourceFile || "",
        },
        $unset: { chapterNumber: "" },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );

    if (updated.createdAt && updated.updatedAt && updated.createdAt.getTime() === updated.updatedAt.getTime()) {
      topicsCreated += 1;
    } else {
      topicsUpdated += 1;
    }

    topicByKey.set(item.topicKey, updated);
    if (!topicsByChapter.has(item.chapterNo)) {
      topicsByChapter.set(item.chapterNo, []);
    }
    topicsByChapter.get(item.chapterNo).push(updated);
  }

  // Migrate and audit pre-existing seed questions in MongoDB
  const { invalidExisting, migratedLinks } = await auditExistingSeedQuestions(topicsByChapter);

  let questionsCreated = 0;
  let questionsUpdated = 0;
  const invalidSeedItems = [];

  for (const q of SEED_QUESTIONS) {
    const chapterTopics = topicsByChapter.get(q.chapterNo) || [];
    const topic =
      (q.topicKey && topicByKey.get(q.topicKey)) ||
      resolveBestTopicForQuestion(q, chapterTopics);
    if (!topic) continue;

    const candidate = {
      ...q,
      topicId: topic._id,
      chapterNo: topic.chapterNo,
      unit: topic.unit,
      stem: q.stem || q.text,
      text: q.stem || q.text,
      answerKey: q.answerKey || q.answer,
      answer: q.answerKey || q.answer,
    };

    const quality = validateQuestionQuality(candidate);
    const nextStatus = quality.valid ? "approved" : "invalid";

    if (!quality.valid) {
      invalidSeedItems.push({
        chapterNo: topic.chapterNo,
        type: q.type,
        preview: String(candidate.stem || "").slice(0, 70),
        errors: quality.errors,
      });
    }

    const existing = await Question.findOne({
      source: "seed",
      stem: candidate.stem,
    });

    if (existing) {
      existing.topicId = topic._id;
      existing.chapterNo = topic.chapterNo;
      existing.unit = topic.unit;
      existing.type = candidate.type;
      existing.text = candidate.text;
      existing.options = candidate.options || [];
      existing.answerKey = candidate.answerKey;
      existing.answer = candidate.answer;
      existing.solutionSteps = candidate.solutionSteps || [];
      existing.markingScheme = candidate.markingScheme || [];
      existing.figureSpec = candidate.figureSpec;
      existing.assertion = candidate.assertion;
      existing.reason = candidate.reason;
      existing.caseStudy = candidate.caseStudy;
      existing.alternative = candidate.alternative;
      existing.explanation = candidate.explanation || "";
      existing.marks = candidate.marks;
      existing.competencyBased = Boolean(candidate.competencyBased);
      existing.bloomLevel = candidate.bloomLevel;
      existing.competencyTag = candidate.competencyTag;
      existing.difficulty = candidate.difficulty || "medium";
      existing.validationErrors = quality.errors;
      if (!quality.valid) {
        existing.status = "invalid";
      } else if (existing.status === "invalid" || existing.status === "draft") {
        existing.status = "approved";
      }
      await existing.save();
      questionsUpdated += 1;
    } else {
      await Question.create({
        topicId: topic._id,
        type: candidate.type,
        stem: candidate.stem,
        text: candidate.text,
        options: candidate.options || [],
        answerKey: candidate.answerKey,
        answer: candidate.answer,
        solutionSteps: candidate.solutionSteps || [],
        markingScheme: candidate.markingScheme || [],
        figureSpec: candidate.figureSpec,
        assertion: candidate.assertion,
        reason: candidate.reason,
        caseStudy: candidate.caseStudy,
        alternative: candidate.alternative,
        explanation: candidate.explanation || "",
        marks: candidate.marks,
        competencyBased: Boolean(candidate.competencyBased),
        bloomLevel: candidate.bloomLevel,
        competencyTag: candidate.competencyTag,
        difficulty: candidate.difficulty || "medium",
        chapterNo: topic.chapterNo,
        unit: topic.unit,
        status: nextStatus,
        source: "seed",
        validationErrors: quality.errors,
      });
      questionsCreated += 1;
    }
  }

  console.info(
    `Seed complete: Topics (${topicsCreated} created, ${topicsUpdated} updated, total=${topicByKey.size}) | Questions (${questionsCreated} created, ${questionsUpdated} updated, ${migratedLinks} migrated to subtopic topicKey).`,
  );

  if (invalidExisting.length > 0) {
    console.warn(`\nMarked ${invalidExisting.length} existing seed question(s) in DB as "invalid":`);
    for (const item of invalidExisting) {
      console.warn(
        `  - [${item.id}] Ch.${item.chapterNo} (${item.type}): "${item.preview}..." -> ${item.errors.join("; ")}`,
      );
    }
  }

  if (invalidSeedItems.length > 0) {
    console.warn(`\nMarked ${invalidSeedItems.length} SEED_QUESTIONS item(s) as "invalid":`);
    for (const item of invalidSeedItems) {
      console.warn(
        `  - Ch.${item.chapterNo} (${item.type}): "${item.preview}..." -> ${item.errors.join("; ")}`,
      );
    }
  }
}

if (import.meta.url === `file://${process.argv[1].replaceAll("\\", "/")}` || process.argv[1]?.endsWith("seed.js")) {
  seed()
    .catch((error) => {
      console.error("Seed failed:", error);
      process.exitCode = 1;
    })
    .finally(async () => {
      await mongoose.disconnect().catch(() => {});
    });
}
