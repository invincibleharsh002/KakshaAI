import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import Question from "../models/Question.model.js";
import Topic from "../models/Topic.model.js";
import { CURRICULUM_TOPICS, SEED_QUESTIONS } from "./curriculum.js";

async function seed() {
  await connectDB();

  let topicsCreated = 0;
  let topicsExisting = 0;
  const topicIdByChapter = new Map();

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
      // Backfill unit/bloomsFocus/chapterNo if missing on older documents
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
      topicIdByChapter.set(item.chapterNo, existing._id);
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
      topicIdByChapter.set(item.chapterNo, created._id);
      topicsCreated += 1;
    }
  }

  let questionsCreated = 0;
  let questionsExisting = 0;

  for (const q of SEED_QUESTIONS) {
    const topicId = topicIdByChapter.get(q.chapterNo);
    if (!topicId) continue;

    const filter = {
      topicId,
      source: "seed",
      text: q.text,
    };

    const result = await Question.updateOne(
      filter,
      {
        $setOnInsert: {
          topicId,
          type: q.type,
          text: q.text,
          caseStudy: q.caseStudy,
          options: q.options || [],
          answer: q.answer,
          explanation: q.explanation || "",
          marks: q.marks,
          bloomLevel: q.bloomLevel,
          competencyTag: q.competencyTag,
          difficulty: q.difficulty || "medium",
          status: "draft",
          source: "seed",
        },
      },
      { upsert: true },
    );

    if (result.upsertedCount > 0) {
      questionsCreated += 1;
    } else {
      questionsExisting += 1;
    }
  }

  console.info(
    `Seed complete: Topics (${topicsCreated} created, ${topicsExisting} existing) | Questions (${questionsCreated} created, ${questionsExisting} existing).`,
  );
}

seed()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect().catch(() => {});
  });
