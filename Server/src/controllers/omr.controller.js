import Assessment from "../models/Assessment.model.js";
import Response from "../models/Response.model.js";
import { buildOmrLayout } from "../omr/layout.js";
import {
  buildOmrSetMappings,
  generateAnswerKeyPdfBuffer,
  generateOmrPdfBuffer,
} from "../omr/omrGenerator.service.js";
import {
  buildClassResultsCsv,
  saveScoredResponses,
  scoreOmrSheet,
} from "../omr/omrScoring.service.js";
import { writeAudit } from "../services/audit/audit.service.js";
import {
  customOmrBodySchema,
  generateOmrBodySchema,
  scoreOmrBatchSchema,
} from "../validators/omr.validator.js";
import { formatZodError, validateObjectId } from "../validators/preboard.validator.js";

function createHttpError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

export async function listOmrAssessments(_req, res, next) {
  try {
    const docs = await Assessment.find({})
      .sort({ createdAt: -1 })
      .limit(30)
      .populate({ path: "questionIds", select: "_id type marks" })
      .lean();

    const items = docs.map((doc) => {
      const objectiveCount = (doc.questionIds || []).filter(
        (q) => q && (q.type === "mcq" || q.type === "assertion_reason"),
      ).length;
      return {
        id: String(doc._id),
        title: doc.title || "Untitled Assessment",
        subject: doc.subject || "Mathematics (Standard)",
        totalMarks: doc.totalMarks || 0,
        objectiveCount,
        createdAt: doc.createdAt,
      };
    });

    return res.json({ items });
  } catch (error) {
    return next(error);
  }
}

export async function generateCustomOmrSheet(req, res, next) {
  try {
    const parsed = customOmrBodySchema.safeParse(req.body || {});
    if (!parsed.success) throw createHttpError(400, formatZodError(parsed.error));

    const data = parsed.data;
    const setCodes = data.setCodes || ["A", "B", "C", "D"];
    const layout = buildOmrLayout({
      questionCount: data.questionCount,
      optionType: data.optionType,
      rollDigits: data.rollDigits,
      setCodes,
    });

    const customId = `CUSTOM-${data.assessmentNumber || "SHEET"}`;
    if (req.query.format === "json") {
      return res.json({
        assessmentId: customId,
        title: data.title,
        setCode: data.setCode,
        layout,
      });
    }

    const pdfBuffer = await generateOmrPdfBuffer({
      assessmentId: customId,
      title: data.title,
      schoolName: data.schoolName,
      subjectName: data.subjectName,
      classSection: data.classSection,
      assessmentNumber: data.assessmentNumber,
      totalMarks: data.totalMarks,
      examDate: data.examDate,
      layout,
      setCode: data.setCode,
    });

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="OMR-Custom-${data.questionCount}Q-${data.optionType}-Set-${data.setCode}.pdf"`,
    );
    return res.send(pdfBuffer);
  } catch (error) {
    return next(error);
  }
}

async function ensureAssessmentOmrSetup(
  assessment,
  { rollDigits = 6, setCodes = ["A", "B", "C", "D"], questionCount: customCount, optionType = "ABCD" } = {},
) {
  const objectiveQuestions = (assessment.questionIds || []).filter(
    (q) => q && (q.type === "mcq" || q.type === "assertion_reason"),
  );

  if (objectiveQuestions.length === 0 && !customCount) {
    throw createHttpError(
      422,
      "This assessment has no objective (MCQ / Assertion-Reason) questions for OMR generation.",
    );
  }

  const questionCount = Math.min(customCount || objectiveQuestions.length, 60);
  const layout =
    assessment.omrLayout &&
    assessment.omrLayout.config?.questionCount === questionCount &&
    assessment.omrLayout.config?.rollDigits === rollDigits &&
    assessment.omrLayout.config?.optionType === optionType
      ? assessment.omrLayout
      : buildOmrLayout({
          questionCount,
          optionType,
          rollDigits,
          setCodes,
        });

  const sets =
    objectiveQuestions.length > 0
      ? assessment.omrSets &&
        Object.keys(assessment.omrSets).length >= setCodes.length &&
        assessment.omrSets.A?.questionCount === Math.min(objectiveQuestions.length, questionCount)
        ? assessment.omrSets
        : buildOmrSetMappings(
            String(assessment._id),
            objectiveQuestions.slice(0, questionCount),
            setCodes,
          )
      : {};

  assessment.omrLayout = layout;
  assessment.omrSets = sets;
  assessment.markModified("omrLayout");
  assessment.markModified("omrSets");
  await assessment.save();

  return { layout, sets };
}

export async function generateOmrSheet(req, res, next) {
  try {
    const { id } = req.params;
    if (!validateObjectId(id)) throw createHttpError(400, "Invalid assessment id.");

    const parsed = generateOmrBodySchema.safeParse(req.body || {});
    if (!parsed.success) throw createHttpError(400, formatZodError(parsed.error));

    const assessment = await Assessment.findById(id).populate({
      path: "questionIds",
      select: "_id type marks answerKey answer chapterNo topicId status",
    });
    if (!assessment) throw createHttpError(404, "Assessment not found.");

    const setCodes = parsed.data.setCodes || ["A", "B", "C", "D"];
    const { layout, sets } = await ensureAssessmentOmrSetup(assessment, {
      rollDigits: parsed.data.rollDigits,
      setCodes,
      questionCount: parsed.data.questionCount,
      optionType: parsed.data.optionType,
    });

    const requestedSet = parsed.data.setCode;
    if (req.query.format === "json") {
      return res.json({
        assessmentId: String(assessment._id),
        title: assessment.title,
        setCode: requestedSet,
        layout,
        sets,
      });
    }

    const pdfBuffer = await generateOmrPdfBuffer({
      assessmentId: String(assessment._id),
      title: assessment.title,
      schoolName: parsed.data.schoolName,
      subjectName: parsed.data.subjectName || assessment.subject || "Mathematics (Standard)",
      classSection: parsed.data.classSection,
      assessmentNumber: parsed.data.assessmentNumber,
      totalMarks: parsed.data.totalMarks !== "" ? parsed.data.totalMarks : assessment.totalMarks || "",
      examDate: parsed.data.examDate,
      layout,
      setCode: requestedSet,
    });

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="OMR-${assessment._id}-Set-${requestedSet}.pdf"`,
    );
    return res.send(pdfBuffer);
  } catch (error) {
    return next(error);
  }
}

export async function getOmrAnswerKey(req, res, next) {
  try {
    const { id } = req.params;
    if (!validateObjectId(id)) throw createHttpError(400, "Invalid assessment id.");

    const assessment = await Assessment.findById(id).populate({
      path: "questionIds",
      select: "_id type marks answerKey answer chapterNo topicId status",
    });
    if (!assessment) throw createHttpError(404, "Assessment not found.");

    const { layout, sets } = await ensureAssessmentOmrSetup(assessment);
    const setCode = String(req.query.setCode || "A").trim().toUpperCase();
    const activeSet = sets[setCode] || sets.A;

    if (req.query.format === "pdf") {
      const pdfBuffer = await generateAnswerKeyPdfBuffer({
        title: assessment.title,
        setCode: activeSet.setCode,
        keyItems: activeSet.items,
      });
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="OMR-AnswerKey-${assessment._id}-Set-${activeSet.setCode}.pdf"`,
      );
      return res.send(pdfBuffer);
    }

    return res.json({
      assessmentId: String(assessment._id),
      title: assessment.title,
      setCode: activeSet.setCode,
      layoutVersion: layout.layoutVersion,
      key: activeSet.items,
      availableSets: Object.keys(sets),
    });
  } catch (error) {
    return next(error);
  }
}

export async function getOmrConfig(req, res, next) {
  try {
    const { id } = req.params;
    if (!validateObjectId(id)) throw createHttpError(400, "Invalid assessment id.");

    const assessment = await Assessment.findById(id).populate({
      path: "questionIds",
      select: "_id type marks answerKey answer chapterNo topicId status",
    });
    if (!assessment) throw createHttpError(404, "Assessment not found.");

    const { layout, sets } = await ensureAssessmentOmrSetup(assessment);
    return res.json({
      assessmentId: String(assessment._id),
      title: assessment.title,
      layout,
      sets,
    });
  } catch (error) {
    return next(error);
  }
}

export async function scoreOmrBatch(req, res, next) {
  try {
    const { id } = req.params;
    if (!validateObjectId(id)) throw createHttpError(400, "Invalid assessment id.");

    const parsed = scoreOmrBatchSchema.safeParse(req.body);
    if (!parsed.success) throw createHttpError(400, formatZodError(parsed.error));

    const assessment = await Assessment.findById(id).populate({
      path: "questionIds",
      select: "_id type marks answerKey answer chapterNo topicId status",
    });
    if (!assessment) throw createHttpError(404, "Assessment not found.");

    const { sets } = await ensureAssessmentOmrSetup(assessment);

    const scored = parsed.data.sheets.map((sheet) => {
      const setObj = sets[sheet.setCode] || sets.A;
      return scoreOmrSheet(sheet, setObj.items, {
        negativeMarking: parsed.data.negativeMarking,
        blankCountsAsZero: parsed.data.blankCountsAsZero,
        classSalt: parsed.data.classSalt,
      });
    });

    const saved = await saveScoredResponses(assessment._id, scored);

    await writeAudit({
      action: "omr.score_batch",
      entityType: "assessment",
      entityId: String(assessment._id),
      actor: req.user?.id || "dev-user",
      metadata: {
        sheetsScored: saved.length,
        negativeMarking: parsed.data.negativeMarking,
        blankCountsAsZero: parsed.data.blankCountsAsZero,
      },
    });

    const avgScore =
      saved.length > 0
        ? Number((saved.reduce((s, r) => s + r.totalScore, 0) / saved.length).toFixed(2))
        : 0;

    return res.status(201).json({
      assessmentId: String(assessment._id),
      scoredCount: saved.length,
      averageScore: avgScore,
      responses: saved,
    });
  } catch (error) {
    return next(error);
  }
}

export async function exportOmrResultsCsv(req, res, next) {
  try {
    const { id } = req.params;
    if (!validateObjectId(id)) throw createHttpError(400, "Invalid assessment id.");

    const responses = await Response.find({ assessmentId: id })
      .sort({ createdAt: 1 })
      .lean();

    const csv = buildClassResultsCsv(responses);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="OMR-Results-${id}.csv"`,
    );
    return res.send(csv);
  } catch (error) {
    return next(error);
  }
}

export async function getOmrAnalytics(req, res, next) {
  try {
    const { id } = req.params;
    if (!validateObjectId(id)) throw createHttpError(400, "Invalid assessment id.");

    const responses = await Response.find({ assessmentId: id }).lean();
    const totalStudents = responses.length;
    const perQuestion = new Map();
    const perChapter = new Map();

    for (const r of responses) {
      for (const item of r.items || []) {
        const qKey = item.questionNumber;
        if (!perQuestion.has(qKey)) {
          perQuestion.set(qKey, {
            questionNumber: qKey,
            chapterNo: item.chapterNo,
            correct: 0,
            incorrect: 0,
            blank: 0,
            multiple: 0,
          });
        }
        const qRow = perQuestion.get(qKey);
        qRow[item.status] = (qRow[item.status] || 0) + 1;

        if (item.chapterNo) {
          if (!perChapter.has(item.chapterNo)) {
            perChapter.set(item.chapterNo, { chapterNo: item.chapterNo, attempts: 0, correct: 0 });
          }
          const chRow = perChapter.get(item.chapterNo);
          chRow.attempts += 1;
          if (item.status === "correct") chRow.correct += 1;
        }
      }
    }

    return res.json({
      assessmentId: id,
      totalStudents,
      averageScore:
        totalStudents > 0
          ? Number((responses.reduce((s, r) => s + r.totalScore, 0) / totalStudents).toFixed(2))
          : 0,
      itemAnalysis: [...perQuestion.values()].sort((a, b) => a.questionNumber - b.questionNumber),
      chapterMastery: [...perChapter.values()]
        .map((c) => ({
          ...c,
          accuracyPercent: c.attempts > 0 ? Math.round((c.correct / c.attempts) * 100) : 0,
        }))
        .sort((a, b) => a.chapterNo - b.chapterNo),
    });
  } catch (error) {
    return next(error);
  }
}
