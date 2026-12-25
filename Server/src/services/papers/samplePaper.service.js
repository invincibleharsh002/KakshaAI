import crypto from "node:crypto";
import mongoose from "mongoose";
import {
  CLASS_10_MATHS_CHAPTERS,
  getSeedTopicsForChapter,
} from "../../constants/ncertCatalog.js";
import Chunk from "../../models/Chunk.model.js";
import PyqPaper from "../../models/PyqPaper.model.js";
import {
  validateAnswerKey,
  validateBlueprint,
  validateQuestionFormat,
} from "./blueprint.service.js";
import {
  extractServerBoardPaperSnippets,
  listServerBoardPapers,
} from "./pyq.service.js";

const CHAPTER_BY_NUMBER = new Map(
  CLASS_10_MATHS_CHAPTERS.map((chapter) => [chapter.number, chapter]),
);

const SCIENCE_CHAPTERS = [
  { number: 1, title: "Chemical Reactions and Equations" },
  { number: 2, title: "Acids, Bases and Salts" },
  { number: 3, title: "Metals and Non-metals" },
  { number: 4, title: "Carbon and its Compounds" },
  { number: 5, title: "Life Processes" },
  { number: 6, title: "Control and Coordination" },
  { number: 7, title: "How do Organisms Reproduce?" },
  { number: 8, title: "Heredity" },
  { number: 9, title: "Light – Reflection and Refraction" },
  { number: 10, title: "The Human Eye and the Colourful World" },
  { number: 11, title: "Electricity" },
  { number: 12, title: "Magnetic Effects of Electric Current" },
  { number: 13, title: "Our Environment" },
];

function buildWeightedChapterPlan(payload, totalQuestions) {
  const catalog =
    payload.subject === "Mathematics"
      ? CLASS_10_MATHS_CHAPTERS.filter((ch) => ch.number !== 11) // Constructions rationalized in CBSE
      : SCIENCE_CHAPTERS;

  const configured = (payload.chapterWeightages || []).filter(
    (entry) => entry.chapterNumber >= 1 && entry.weightage > 0,
  );

  const entries = configured.length
    ? configured.map((entry) => {
        const match = catalog.find((c) => c.number === entry.chapterNumber);
        return {
          chapterNumber: entry.chapterNumber,
          chapterTitle: match?.title || `Chapter ${entry.chapterNumber}`,
          weightage: entry.weightage,
        };
      })
    : catalog.map((ch) => ({
        chapterNumber: ch.number,
        chapterTitle: ch.title,
        weightage: 10,
      }));

  const totalWeight = entries.reduce((sum, item) => sum + item.weightage, 0) || 1;
  const plan = [];

  for (const entry of entries) {
    const share = Math.max(1, Math.round((entry.weightage / totalWeight) * totalQuestions));
    for (let i = 0; i < share; i += 1) {
      plan.push(entry);
    }
  }

  const distributed = [];
  for (let idx = 0; idx < totalQuestions; idx += 1) {
    distributed.push(plan[idx % plan.length]);
  }
  return distributed;
}

function getTopicForSlot(subject, chapterNumber, slotIndex) {
  if (subject !== "Mathematics") {
    return null;
  }
  const topics = getSeedTopicsForChapter(chapterNumber);
  if (!topics.length) return null;
  return topics[slotIndex % topics.length];
}

function buildPreBoardPrompt({ section, questionNumber, chapterTitle, topicItem, stream, referenceYear }) {
  const topicLabel = topicItem?.topic || chapterTitle;
  const outcomeHint = topicItem?.learningOutcome
    ? ` Focus: ${topicItem.learningOutcome}`
    : "";
  const yearTag = referenceYear ? ` (patterned on CBSE ${referenceYear} ${stream})` : "";

  switch (section.type) {
    case "MCQ":
      return `Q${questionNumber}. [MCQ · ${chapterTitle}] Based on ${topicLabel}${yearTag}, select the correct option from (A), (B), (C), or (D).${outcomeHint}`;
    case "Assertion-Reason":
      return `Q${questionNumber}. [Assertion-Reason · ${chapterTitle}] Assertion (A) and Reason (R) are given on ${topicLabel}${yearTag}. Choose whether both are true and R is the correct explanation of A.${outcomeHint}`;
    case "Case-Based":
      return `Q${questionNumber}. [Case Study · ${chapterTitle}] A real-world scenario applying ${topicLabel}${yearTag} is presented. Answer sub-parts (i), (ii), and (iii) using step-wise NCERT reasoning.${outcomeHint}`;
    case "Long Answer":
      return `Q${questionNumber}. [Long Answer · ${chapterTitle}] Derive or solve a multi-step board-level problem on ${topicLabel}${yearTag}, showing all intermediate steps, formulas, and units clearly.${outcomeHint}`;
    default:
      return `Q${questionNumber}. [Short Answer · ${chapterTitle}] Solve a structured problem on ${topicLabel}${yearTag} and state the underlying theorem or formula.${outcomeHint}`;
  }
}

function buildDraftAnswer({ section, chapterTitle, topicItem }) {
  const topicLabel = topicItem?.topic || chapterTitle;
  if (section.type === "MCQ") {
    return `Correct option aligned with NCERT ${chapterTitle} (${topicLabel}). Verify final numerical value before student distribution.`;
  }
  if (section.type === "Assertion-Reason") {
    return `State whether Assertion (A) and Reason (R) are individually true and whether R justifies A using ${topicLabel}.`;
  }
  return `Worked solution using standard CBSE steps for ${topicLabel} (${chapterTitle}). Review final numerical answer before printing.`;
}

function buildDraftMarkingScheme(marks, type) {
  if (marks <= 1) {
    return "1 mark for the correct option/statement.";
  }
  if (marks === 2) {
    return "1 mark for correct formula/setup + 1 mark for accurate final answer.";
  }
  if (marks === 3) {
    return "1 mark for formula/diagram + 1 mark for substitution & simplification + 1 mark for final answer with units.";
  }
  if (type === "Case-Based" || marks === 4) {
    return "Sub-part (i): 1 mark; Sub-part (ii): 1 mark; Sub-part (iii): 2 marks (with internal choice).";
  }
  return `Step-wise CBSE rubric totaling ${marks} marks: 1 mark given/formula, ${Math.max(1, marks - 2)} marks working & justification, 1 mark final answer.`;
}

function normalizedText(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export async function generateDraftSamplePaper(payload) {
  const blueprint = validateBlueprint(payload);
  if (!blueprint.valid) {
    const error = new Error(blueprint.message);
    error.statusCode = 422;
    throw error;
  }

  const dbConnected = mongoose.connection.readyState === 1;
  const stream = payload.paperStream || "Standard";

  // 1. Load uploaded MongoDB PYQs if DB is connected
  let pyqs = [];
  if (dbConnected) {
    const pyqIds = (payload.referencedPyqIds || []).filter((id) =>
      mongoose.Types.ObjectId.isValid(id),
    );
    const pyqFilter = pyqIds.length
      ? { _id: { $in: pyqIds } }
      : {
          board: payload.board,
          classLevel: payload.classLevel,
          subject: payload.subject,
        };
    pyqs = await PyqPaper.find(pyqFilter).limit(20).lean();
  }

  // 2. Resolve server-stored previous-year board papers (user-selected or auto-matched)
  let selectedServerPaths = (payload.serverPaperPaths || []).slice(0, 8);
  if (selectedServerPaths.length === 0) {
    const library = await listServerBoardPapers({
      subject: payload.subject,
      stream: stream === "General" ? undefined : stream,
    });
    const candidates = library.papers.filter((item) => item.stream !== "Answer Key");
    selectedServerPaths = candidates.slice(0, 4).map((item) => item.relativePath);
  }

  const serverPaperReferences = [];
  for (const relativePath of selectedServerPaths.slice(0, 4)) {
    try {
      const extracted = await extractServerBoardPaperSnippets(relativePath, 10);
      serverPaperReferences.push(extracted);
    } catch {
      // Skip unreadable/missing path safely without failing whole generation
    }
  }

  // 3. Load NCERT chunks from MongoDB when connected
  let ncertChunks = [];
  if (dbConnected) {
    const chapterNumbers = (payload.chapterWeightages || []).map((c) => c.chapterNumber);
    ncertChunks = await Chunk.find({
      subject: payload.subject,
      ...(chapterNumbers.length ? { chapterNumber: { $in: chapterNumbers } } : {}),
    })
      .limit(80)
      .lean();
  }

  const totalQuestions = payload.sections.reduce((sum, section) => sum + section.count, 0);
  const chapterPlan = buildWeightedChapterPlan(payload, totalQuestions);

  const questions = [];
  let questionNumber = 1;

  for (const section of payload.sections) {
    for (let index = 0; index < section.count; index += 1) {
      const slot = chapterPlan[questionNumber - 1];
      const topicItem = getTopicForSlot(payload.subject, slot.chapterNumber, questionNumber - 1);
      const chapterChunk = ncertChunks.find(
        (chunk) => chunk.chapterNumber === slot.chapterNumber,
      );
      const serverRef =
        serverPaperReferences.length > 0
          ? serverPaperReferences[(questionNumber - 1) % serverPaperReferences.length]
          : null;
      const serverSnippet =
        serverRef?.questions?.length > 0
          ? serverRef.questions[(questionNumber - 1) % serverRef.questions.length]
          : null;

      const prompt = buildPreBoardPrompt({
        section,
        questionNumber,
        chapterTitle: slot.chapterTitle,
        topicItem,
        stream,
        referenceYear: serverRef?.year || null,
      });

      const candidateNorm = normalizedText(prompt);
      const duplicateWarning =
        pyqs.some((pyq) =>
          (pyq.parsedQuestions || []).some((item) => {
            const reference = normalizedText(item.text);
            return reference && candidateNorm && reference === candidateNorm;
          }),
        ) ||
        serverPaperReferences.some((ref) =>
          (ref.questions || []).some((item) => {
            const reference = normalizedText(item.text);
            return reference && candidateNorm && reference === candidateNorm;
          }),
        );

      const citations = [];
      if (chapterChunk) {
        citations.push({
          kind: "ncert",
          sourceFile: chapterChunk.sourceFile,
          relativePath: chapterChunk.relativePath,
          pageNumber: chapterChunk.pageNumber,
          excerpt: String(chapterChunk.content || "").slice(0, 220),
        });
      } else {
        const chapterMeta = CHAPTER_BY_NUMBER.get(slot.chapterNumber);
        citations.push({
          kind: "ncert",
          sourceFile: chapterMeta?.sourceFile || `CBSE ${payload.subject} Ch. ${slot.chapterNumber}`,
          relativePath: chapterMeta?.sourceFile
            ? `Class-10-maths-ncert/${chapterMeta.sourceFile}`
            : "",
          excerpt: topicItem?.learningOutcome || `NCERT ${slot.chapterTitle} competency alignment.`,
        });
      }

      if (serverRef) {
        citations.push({
          kind: "pyq",
          sourceFile: serverRef.sourceFile,
          relativePath: serverRef.relativePath,
          year: serverRef.year || undefined,
          pageNumber: serverSnippet?.pageNumber || 1,
          excerpt: serverSnippet?.text
            ? `Pattern reference (${serverRef.stream}): ${serverSnippet.text.slice(0, 180)}`
            : `Grounded in server board paper (${serverRef.stream}${serverRef.year ? ` ${serverRef.year}` : ""}); original pre-board framing.`,
        });
      }

      for (const pyq of pyqs.slice(0, 2)) {
        citations.push({
          kind: "pyq",
          sourceFile: pyq.originalName,
          year: pyq.year,
          pyqId: String(pyq._id),
          excerpt: "Referenced from uploaded PYQ registry; not copied verbatim.",
        });
      }

      questions.push({
        _id: new mongoose.Types.ObjectId(),
        section: section.name,
        questionNumber: String(questionNumber),
        type: section.type,
        chapterNumber: slot.chapterNumber,
        chapterTitle: slot.chapterTitle,
        prompt,
        marks: section.marksPerQuestion,
        answer: buildDraftAnswer({ section, chapterTitle: slot.chapterTitle, topicItem }),
        markingScheme: buildDraftMarkingScheme(section.marksPerQuestion, section.type),
        citations,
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
    referencedServerPapers: serverPaperReferences.map((ref) => ({
      sourceFile: ref.sourceFile,
      relativePath: ref.relativePath,
      year: ref.year,
      stream: ref.stream,
      extractedItems: ref.questions?.length || 0,
    })),
    validation: {
      marksSumValid: blueprint.valid,
      duplicateWarnings: questions.filter((question) => question.duplicateWarning).length,
      answerKeyValid: validateAnswerKey(questions),
      formatValid: validateQuestionFormat(questions),
    },
    draftId: crypto.randomUUID(),
  };
}
