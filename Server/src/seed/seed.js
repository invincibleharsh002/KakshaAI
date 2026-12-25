import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import Question from "../models/Question.model.js";
import Topic from "../models/Topic.model.js";
import { validateQuestionQuality } from "../validators/questionQuality.validator.js";
import { CURRICULUM_TOPICS, SEED_QUESTIONS } from "./curriculum.js";

async function auditExistingSeedQuestions() {
  const existingSeeds = await Question.find({ source: "seed" }).lean();
  const invalidExisting = [];

  for (const doc of existingSeeds) {
    const quality = validateQuestionQuality(doc);
    if (!quality.valid) {
      await Question.updateOne(
        { _id: doc._id },
        {
          $set: {
            status: "invalid",
            validationErrors: quality.errors,
          },
        },
      );
      invalidExisting.push({
        id: String(doc._id),
        chapterNo: doc.chapterNo ?? "?",
        type: doc.type,
        preview: String(doc.stem || doc.text || "").slice(0, 70),
        errors: quality.errors,
      });
    }
  }

  return invalidExisting;
}

async function seed() {
  await connectDB();

  let topicsCreated = 0;
  let topicsExisting = 0;
  const topicByChapter = new Map();

  for (const item of CURRICULUM_TOPICS) {
    const filter = {
      board: "CBSE",
      classLevel: "Class 10",
      subject: "Mathematics",
      chapterNo: item.chapterNo,
      topic: item.topic,
    };

    const existing = await Topic.findOne(filter);
    if (existing) {
      let changed = false;
      if (!existing.unit) {
        existing.unit = item.unit;
        changed = true;
      }
      if (!existing.bloomsFocus) {
        existing.bloomsFocus = item.bloomsFocus;
        changed = true;
      }
      if (!existing.chapterNo) {
        existing.chapterNo = item.chapterNo;
        changed = true;
      }
      if (changed) await existing.save();
      topicByChapter.set(item.chapterNo, existing);
      topicsExisting += 1;
    } else {
      const created = await Topic.create({
        board: "CBSE",
        classLevel: "Class 10",
        subject: "Mathematics",
        chapterNo: item.chapterNo,
        chapterNumber: item.chapterNo,
        chapter: item.chapter,
        topic: item.topic,
        unit: item.unit,
        learningOutcome: item.learningOutcome,
        competencyTag: item.competencyTag,
        weightage: item.weightage,
        bloomsFocus: item.bloomsFocus,
      });
      topicByChapter.set(item.chapterNo, created);
      topicsCreated += 1;
    }
  }

  // Audit any pre-existing seed questions in MongoDB and mark failing ones invalid.
  const invalidExisting = await auditExistingSeedQuestions();

  let questionsCreated = 0;
  let questionsUpdated = 0;
  const invalidSeedItems = [];

  for (const q of SEED_QUESTIONS) {
    const topic = topicByChapter.get(q.chapterNo);
    if (!topic) continue;

    const candidate = {
      ...q,
      topicId: topic._id,
      chapterNo: q.chapterNo,
      unit: q.unit || topic.unit,
      stem: q.stem || q.text,
      text: q.stem || q.text,
      answerKey: q.answerKey || q.answer,
      answer: q.answerKey || q.answer,
    };

    const quality = validateQuestionQuality(candidate);
    const nextStatus = quality.valid ? "draft" : "invalid";

    if (!quality.valid) {
      invalidSeedItems.push({
        chapterNo: q.chapterNo,
        type: q.type,
        preview: String(candidate.stem || "").slice(0, 70),
        errors: quality.errors,
      });
    }

    const filter = {
      topicId: topic._id,
      source: "seed",
      stem: candidate.stem,
    };

    const existing = await Question.findOne(filter);
    if (existing) {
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
      existing.chapterNo = candidate.chapterNo;
      existing.unit = candidate.unit;
      existing.validationErrors = quality.errors;
      if (!quality.valid) {
        existing.status = "invalid";
      } else if (existing.status === "invalid") {
        existing.status = "draft";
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
        chapterNo: candidate.chapterNo,
        unit: candidate.unit,
        status: nextStatus,
        source: "seed",
        validationErrors: quality.errors,
      });
      questionsCreated += 1;
    }
  }

  console.info(
    `Seed complete: Topics (${topicsCreated} created, ${topicsExisting} existing) | Questions (${questionsCreated} created, ${questionsUpdated} updated).`,
  );

  if (invalidExisting.length > 0) {
    console.warn(`\nMarked ${invalidExisting.length} existing seed question(s) in DB as "invalid":`);
    for (const item of invalidExisting) {
      console.warn(`  - [${item.id}] Ch.${item.chapterNo} (${item.type}): "${item.preview}..." -> ${item.errors.join("; ")}`);
    }
  }

  if (invalidSeedItems.length > 0) {
    console.warn(`\nMarked ${invalidSeedItems.length} SEED_QUESTIONS item(s) as "invalid":`);
    for (const item of invalidSeedItems) {
      console.warn(`  - Ch.${item.chapterNo} (${item.type}): "${item.preview}..." -> ${item.errors.join("; ")}`);
    }
  }
}

seed()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect().catch(() => {});
  });
