import { CBSE_MATH_STANDARD_BLUEPRINT } from "../config/cbseMathBlueprint.js";
import Question from "../models/Question.model.js";
import Topic from "../models/Topic.model.js";
import {
  createPreboardAssessment,
  getPreboardAssessmentById,
} from "../services/assessment/preboard.service.js";
import {
  createQuestionSchema,
  formatZodError,
  listQuestionsQuerySchema,
  preboardBlueprintSchema,
  validateObjectId,
} from "../validators/preboard.validator.js";
import { validateQuestionQuality } from "../validators/questionQuality.validator.js";

function createHttpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

export async function listTopics(_req, res, next) {
  try {
    const topics = await Topic.find()
      .sort({ chapterNo: 1, chapterNumber: 1, createdAt: 1 })
      .lean();
    res.json({ topics, total: topics.length });
  } catch (error) {
    next(error);
  }
}

export async function listQuestions(req, res, next) {
  try {
    const parsed = listQuestionsQuerySchema.safeParse({
      topicId: req.query.topicId || undefined,
      type: req.query.type || undefined,
      status: req.query.status || undefined,
      chapterNo: req.query.chapterNo || undefined,
    });
    if (!parsed.success) {
      throw createHttpError(400, formatZodError(parsed.error));
    }

    const filter = {};
    if (parsed.data.topicId) filter.topicId = parsed.data.topicId;
    if (parsed.data.type) filter.type = parsed.data.type;
    if (parsed.data.status) filter.status = parsed.data.status;
    if (parsed.data.chapterNo) filter.chapterNo = parsed.data.chapterNo;

    const questions = await Question.find(filter)
      .populate("topicId", "chapterNo chapterNumber chapter topic unit bloomsFocus")
      .sort({ createdAt: -1 })
      .lean();

    res.json({ questions, total: questions.length });
  } catch (error) {
    next(error);
  }
}

export async function createQuestion(req, res, next) {
  try {
    const parsed = createQuestionSchema.safeParse(req.body);
    if (!parsed.success) {
      throw createHttpError(400, formatZodError(parsed.error));
    }

    const topic = await Topic.findById(parsed.data.topicId).lean();
    if (!topic) {
      throw createHttpError(404, "Referenced topicId does not exist.");
    }

    const payload = {
      ...parsed.data,
      chapterNo: parsed.data.chapterNo ?? topic.chapterNo ?? topic.chapterNumber,
      unit: parsed.data.unit ?? topic.unit,
    };

    const quality = validateQuestionQuality(payload);
    if (!quality.valid) {
      throw createHttpError(422, `Quality gate failed: ${quality.errors.join(" ")}`);
    }

    const question = await Question.create({
      ...payload,
      validationErrors: [],
    });
    res.status(201).json({ question });
  } catch (error) {
    next(error);
  }
}

export async function approveQuestion(req, res, next) {
  try {
    const { id } = req.params;
    if (!validateObjectId(id)) {
      throw createHttpError(400, "Invalid question id.");
    }

    const existing = await Question.findById(id).populate(
      "topicId",
      "chapterNo chapterNumber chapter topic unit bloomsFocus",
    );
    if (!existing) {
      throw createHttpError(404, "Question not found.");
    }

    const quality = validateQuestionQuality(existing.toObject());
    if (!quality.valid) {
      existing.status = "invalid";
      existing.validationErrors = quality.errors;
      await existing.save();
      throw createHttpError(
        422,
        `Question failed quality gate and was marked invalid: ${quality.errors.join(" ")}`,
      );
    }

    existing.status = "approved";
    existing.validationErrors = [];
    await existing.save();

    res.json({ question: existing.toObject() });
  } catch (error) {
    next(error);
  }
}

export function getDefaultPreboardBlueprint(_req, res) {
  res.json({ blueprint: CBSE_MATH_STANDARD_BLUEPRINT });
}

export async function generatePreboardPaper(req, res, next) {
  try {
    const parsed = preboardBlueprintSchema.safeParse(req.body);
    if (!parsed.success) {
      throw createHttpError(400, formatZodError(parsed.error));
    }

    const result = await createPreboardAssessment(parsed.data);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
}

export async function getPreboardAssessment(req, res, next) {
  try {
    const { id } = req.params;
    if (!validateObjectId(id)) {
      throw createHttpError(400, "Invalid assessment id.");
    }

    const result = await getPreboardAssessmentById(id);
    if (!result) {
      throw createHttpError(404, "Assessment not found.");
    }

    res.json(result);
  } catch (error) {
    next(error);
  }
}
