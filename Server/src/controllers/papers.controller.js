import fs from "node:fs";
import crypto from "node:crypto";
import mongoose from "mongoose";
import PyqPaper from "../models/PyqPaper.model.js";
import SamplePaper from "../models/SamplePaper.model.js";
import { writeAudit } from "../services/audit/audit.service.js";
import { generateDraftSamplePaper } from "../services/papers/samplePaper.service.js";
import {
  calculateBlueprintMarks,
  validateAnswerKey,
  validateQuestionFormat,
} from "../services/papers/blueprint.service.js";
import {
  ensurePyqDirectory,
  extractQuestionsFromPdfBuffer,
  listServerBoardPapers,
  parseJsonOrCsv,
} from "../services/papers/pyq.service.js";
import {
  formatZodError,
  generateSamplePaperSchema,
  patchSamplePaperSchema,
  pyqUploadMetadataSchema,
  validateObjectId,
} from "../validators/paper.validator.js";

function createHttpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function sanitizePyqForClient(doc) {
  if (!doc) return doc;
  const plain = typeof doc.toObject === "function" ? doc.toObject() : { ...doc };
  delete plain.storagePath;
  return plain;
}

export async function listServerBoardPaperLibrary(req, res, next) {
  try {
    let year;
    if (req.query.year !== undefined && req.query.year !== "") {
      year = Number(req.query.year);
      if (!Number.isInteger(year) || year < 2000 || year > 2100) {
        throw createHttpError(400, "year must be a valid 4-digit year.");
      }
    }

    const result = await listServerBoardPapers({
      subject: req.query.subject ? String(req.query.subject) : undefined,
      year,
      stream: req.query.stream ? String(req.query.stream) : undefined,
      query: req.query.q ? String(req.query.q) : undefined,
    });

    res.json(result);
  } catch (error) {
    next(error);
  }
}

export async function listPyqPapers(req, res, next) {
  try {
    const dbConnected = mongoose.connection.readyState === 1;
    const filter = {};
    for (const key of ["board", "classLevel", "subject"]) {
      if (req.query[key]) filter[key] = String(req.query[key]);
    }
    if (req.query.year !== undefined && req.query.year !== "") {
      const parsedYear = Number(req.query.year);
      if (!Number.isInteger(parsedYear) || parsedYear < 2000 || parsedYear > 2100) {
        throw createHttpError(400, "year must be a valid 4-digit year.");
      }
      filter.year = parsedYear;
    }

    const uploadedPapers = dbConnected
      ? (await PyqPaper.find(filter).sort({ year: -1, createdAt: -1 }).lean()).map(
          sanitizePyqForClient,
        )
      : [];

    const serverLibrary = await listServerBoardPapers({
      subject: filter.subject,
      year: filter.year,
      stream: req.query.stream ? String(req.query.stream) : undefined,
      query: req.query.q ? String(req.query.q) : undefined,
    });

    res.json({
      dbConnected,
      papers: uploadedPapers,
      total: uploadedPapers.length,
      serverLibrary: serverLibrary.papers,
      serverLibraryTotal: serverLibrary.total,
      availableYears: serverLibrary.availableYears,
      availableStreams: serverLibrary.availableStreams,
    });
  } catch (error) {
    next(error);
  }
}

export async function uploadPyqPaper(req, res, next) {
  const uploadedPath = req.file?.path;
  let persisted = false;

  try {
    if (!req.file) throw createHttpError(400, "A PDF, JSON, or CSV file is required.");

    const parsed = pyqUploadMetadataSchema.safeParse(req.body);
    if (!parsed.success) {
      throw createHttpError(400, formatZodError(parsed.error));
    }

    await ensurePyqDirectory();
    const buffer = await fs.promises.readFile(req.file.path);
    const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");

    const existing = await PyqPaper.findOne({ sha256 }).lean();
    if (existing) {
      throw createHttpError(409, "This PYQ file has already been uploaded.");
    }

    let parsingStatus = "pending";
    let parsedQuestions = [];
    let parsingError = "";

    if (req.file.mimetype === "application/pdf") {
      const parsedPdf = await extractQuestionsFromPdfBuffer(buffer);
      parsingStatus = parsedPdf.status;
      parsedQuestions = parsedPdf.questions;
      parsingError = parsedPdf.error;
    } else {
      const parsedFile = await parseJsonOrCsv(req.file.path, req.file.mimetype);
      parsingStatus = parsedFile.status;
      parsedQuestions = parsedFile.questions;
      parsingError = parsedFile.error;
    }

    const paper = await PyqPaper.create({
      ...parsed.data,
      originalName: req.file.originalname,
      storagePath: req.file.path,
      mimeType: req.file.mimetype,
      sizeBytes: req.file.size,
      sha256,
      parsingStatus,
      parsedQuestions,
      parsingError,
    });
    persisted = true;

    const audit = await writeAudit({
      action: "pyq.upload",
      entityType: "pyq_paper",
      entityId: String(paper._id),
      actor: req.user?.id || "dev-user",
      metadata: { originalName: paper.originalName, sha256, parsingStatus },
    });

    res.status(201).json({ paper: sanitizePyqForClient(paper), auditId: String(audit._id) });
  } catch (error) {
    if (uploadedPath && !persisted) {
      await fs.promises.unlink(uploadedPath).catch(() => {});
    }
    next(error);
  }
}

export async function listSamplePapers(req, res, next) {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.json({ dbConnected: false, papers: [], total: 0 });
    }
    const filter = {};
    if (req.query.subject) filter.subject = String(req.query.subject);
    if (req.query.status) filter.status = String(req.query.status);

    const papers = await SamplePaper.find(filter)
      .sort({ createdAt: -1 })
      .limit(20)
      .select("-sections.citations.excerpt")
      .lean();

    return res.json({ dbConnected: true, papers, total: papers.length });
  } catch (error) {
    return next(error);
  }
}

export async function generateSamplePaper(req, res, next) {
  try {
    const parsed = generateSamplePaperSchema.safeParse(req.body);
    if (!parsed.success) throw createHttpError(400, formatZodError(parsed.error));

    const draft = await generateDraftSamplePaper(parsed.data);
    const dbConnected = mongoose.connection.readyState === 1;

    if (!dbConnected) {
      return res.status(201).json({
        saved: false,
        dbConnected: false,
        referencedServerPapers: draft.referencedServerPapers,
        paper: {
          _id: draft.draftId,
          board: parsed.data.board,
          classLevel: parsed.data.classLevel,
          subject: parsed.data.subject,
          examYear: parsed.data.examYear,
          patternPreset: parsed.data.patternPreset,
          paperStream: parsed.data.paperStream,
          totalMarks: parsed.data.totalMarks,
          durationMinutes: parsed.data.durationMinutes,
          blueprint: parsed.data.sections,
          referencedPyqIds: [],
          chapterWeightages: parsed.data.chapterWeightages,
          sections: draft.questions,
          status: "draft",
          validation: draft.validation,
          createdAt: new Date().toISOString(),
        },
      });
    }

    const paper = await SamplePaper.create({
      board: parsed.data.board,
      classLevel: parsed.data.classLevel,
      subject: parsed.data.subject,
      examYear: parsed.data.examYear,
      patternPreset: parsed.data.patternPreset,
      totalMarks: parsed.data.totalMarks,
      durationMinutes: parsed.data.durationMinutes,
      blueprint: parsed.data.sections,
      referencedPyqIds: draft.pyqIds,
      chapterWeightages: parsed.data.chapterWeightages,
      sections: draft.questions,
      validation: draft.validation,
    });

    const audit = await writeAudit({
      action: "sample_paper.generate",
      entityType: "sample_paper",
      entityId: String(paper._id),
      actor: req.user?.id || "dev-user",
      metadata: {
        subject: paper.subject,
        totalMarks: paper.totalMarks,
        referencedPyqIds: draft.pyqIds.map(String),
        referencedServerPapers: draft.referencedServerPapers.map((p) => p.relativePath),
      },
    });
    paper.auditReferences.push(audit._id);
    await paper.save();

    return res.status(201).json({
      saved: true,
      dbConnected: true,
      referencedServerPapers: draft.referencedServerPapers,
      paper,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getSamplePaper(req, res, next) {
  try {
    if (!validateObjectId(req.params.id)) throw createHttpError(400, "Invalid sample paper id.");
    const paper = await SamplePaper.findById(req.params.id).lean();
    if (!paper) throw createHttpError(404, "Sample paper not found.");
    res.json({ paper });
  } catch (error) {
    next(error);
  }
}

export async function patchSamplePaper(req, res, next) {
  try {
    if (!validateObjectId(req.params.id)) throw createHttpError(400, "Invalid sample paper id.");
    const parsed = patchSamplePaperSchema.safeParse(req.body);
    if (!parsed.success) throw createHttpError(400, formatZodError(parsed.error));

    const paper = await SamplePaper.findById(req.params.id);
    if (!paper) throw createHttpError(404, "Sample paper not found.");

    if (parsed.data.status) paper.status = parsed.data.status;
    if (parsed.data.sections) paper.sections = parsed.data.sections;

    const marksSum = calculateBlueprintMarks(
      paper.sections.map((question) => ({
        count: 1,
        marksPerQuestion: question.marks,
      })),
    );
    if (marksSum !== paper.totalMarks) {
      throw createHttpError(
        422,
        `Edited question marks sum to ${marksSum}, but totalMarks is ${paper.totalMarks}.`,
      );
    }

    paper.validation.marksSumValid = true;
    paper.validation.formatValid = validateQuestionFormat(paper.sections);
    paper.validation.answerKeyValid = validateAnswerKey(paper.sections);

    if (parsed.data.status === "approved") {
      if (!paper.validation.formatValid) {
        throw createHttpError(422, "The paper has format errors and cannot be approved.");
      }
      if (!paper.validation.answerKeyValid) {
        throw createHttpError(
          422,
          "Complete answer keys and marking schemes before approving this paper.",
        );
      }
    }

    const audit = await writeAudit({
      action: parsed.data.status === "approved" ? "sample_paper.approve" : "sample_paper.edit",
      entityType: "sample_paper",
      entityId: String(paper._id),
      actor: req.user?.id || "dev-user",
      metadata: {
        status: paper.status,
        questionCount: paper.sections.length,
      },
    });
    paper.auditReferences.push(audit._id);
    await paper.save();

    res.json({ paper });
  } catch (error) {
    next(error);
  }
}
