import mongoose from "mongoose";
import Chunk from "../../models/Chunk.model.js";
import PyqPaper from "../../models/PyqPaper.model.js";
import {
  validateAnswerKey,
  validateBlueprint,
  validateQuestionFormat,
} from "./blueprint.service.js";

function chooseChapter(payload) {
  if (payload.chapterWeightages?.length) {
    const ordered = [...payload.chapterWeightages].sort(
      (a, b) => b.weightage - a.weightage,
    );
    return ordered[0].chapterNumber;
  }
  return payload.subject === "Mathematics" ? 1 : null;
}

function buildPrompt(section, questionIndex, chapterTitle) {
  const number = questionIndex + 1;
  if (section.type === "MCQ") {
    return `Choose the correct option for a ${chapterTitle || "syllabus"} concept-based objective question (${number}).`;
  }
  if (section.type === "Assertion-Reason") {
    return `Assertion-Reason: Analyse the statement and reason based on ${chapterTitle || "the prescribed syllabus"}; select the correct relationship.`;
  }
  if (section.type === "Case-Based") {
    return `Read the given case study about ${chapterTitle || "a syllabus application"} and answer the sub-parts using NCERT concepts.`;
  }
  if (section.type === "Long Answer") {
    return `Explain and solve a multi-step ${chapterTitle || "syllabus"} problem, showing reasoning and calculations.`;
  }
  return `Answer a short ${chapterTitle || "syllabus"} problem and state the concept or formula used.`;
}

function normalizedText(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// TODO: Replace text retrieval below with MongoDB Atlas Vector Search or a configured text-index query.

export async function generateDraftSamplePaper(payload) {
  const blueprint = validateBlueprint(payload);
  if (!blueprint.valid) {
    const error = new Error(blueprint.message);
    error.statusCode = 422;
    throw error;
  }

  const pyqIds = payload.referencedPyqIds.filter((id) =>
    mongoose.Types.ObjectId.isValid(id),
  );
  const pyqFilter = pyqIds.length
    ? { _id: { $in: pyqIds } }
    : {
        board: payload.board,
        classLevel: payload.classLevel,
        subject: payload.subject,
      };
  const pyqs = await PyqPaper.find(pyqFilter).limit(20).lean();

  let ncertChunks = [];
  if (mongoose.connection.readyState === 1) {
    const chapterNumber = chooseChapter(payload);
    ncertChunks = await Chunk.find({
      subject: payload.subject,
      ...(chapterNumber ? { chapterNumber } : {}),
    })
      .limit(40)
      .lean();
  }

  const chosenChapter = chooseChapter(payload);
  const chapterChunk = ncertChunks.find(
    (chunk) => !chosenChapter || chunk.chapterNumber === chosenChapter,
  );
  const chapterTitle =
    chapterChunk?.chapterTitle ||
    (payload.subject === "Mathematics" ? "NCERT Mathematics" : "NCERT Science");

  const questions = [];
  let questionNumber = 1;
  for (const section of payload.sections) {
    for (let index = 0; index < section.count; index += 1) {
      const prompt = buildPrompt(section, index, chapterTitle);
      const duplicateWarning = pyqs.some((pyq) =>
        (pyq.parsedQuestions || []).some((item) => {
          const reference = normalizedText(item.text);
          const candidate = normalizedText(prompt);
          return reference && candidate && reference === candidate;
        }),
      );

      questions.push({
        section: section.name,
        questionNumber: String(questionNumber),
        type: section.type,
        chapterNumber: chosenChapter || undefined,
        chapterTitle,
        prompt,
        marks: section.marksPerQuestion,
        answer:
          "TODO: Add the approved answer or worked solution from the NCERT/teacher-reviewed source.",
        markingScheme:
          "TODO: Add a step-wise marking rubric aligned to this question.",
        citations: [
          chapterChunk
            ? {
                kind: "ncert",
                sourceFile: chapterChunk.sourceFile,
                relativePath: chapterChunk.relativePath,
                pageNumber: chapterChunk.pageNumber,
                excerpt: String(chapterChunk.content || "").slice(0, 240),
              }
            : {
                kind: "syllabus",
                sourceFile: "CBSE syllabus metadata",
                excerpt: "TODO: Link syllabus competency and weightage metadata.",
              },
          ...pyqs.slice(0, 2).map((pyq) => ({
            kind: "pyq",
            sourceFile: pyq.originalName,
            year: pyq.year,
            pyqId: String(pyq._id),
            excerpt: "Referenced for board-style pattern; not copied verbatim.",
          })),
        ],
        status: "draft",
        duplicateWarning,
      });
      questionNumber += 1;
    }
  }

  return {
    blueprint,
    questions,
    pyqIds: pyqs.map((pyq) => pyq._id),
    validation: {
      marksSumValid: blueprint.valid,
      duplicateWarnings: questions.filter((question) => question.duplicateWarning).length,
      answerKeyValid: validateAnswerKey(questions),
      formatValid: validateQuestionFormat(questions),
    },
  };
}
