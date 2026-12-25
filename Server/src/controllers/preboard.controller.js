import { DEFAULT_PREBOARD_BLUEPRINT } from "../constants/defaultPreboardBlueprint.js";
import Question from "../models/Question.model.js";
import Topic from "../models/Topic.model.js";
import { createPreboardAssessment } from "../services/assessment/preboard.service.js";
import {
  createQuestionSchema,
  formatZodError,
  listQuestionsQuerySchema,
  preboardBlueprintSchema,
  validateObjectId,
} from "../validators/preboard.validator.js";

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
    });
    if (!parsed.success) {
      throw createHttpError(400, formatZodError(parsed.error));
    }

    const filter = {};
    if (parsed.data.topicId) filter.topicId = parsed.data.topicId;
    if (parsed.data.type) filter.type = parsed.data.type;
    if (parsed.data.status) filter.status = parsed.data.status;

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

    const topicExists = await Topic.exists({ _id: parsed.data.topicId });
    if (!topicExists) {
      throw createHttpError(404, "Referenced topicId does not exist.");
    }

    const question = await Question.create(parsed.data);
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

    const question = await Question.findByIdAndUpdate(
      id,
      { status: "approved" },
      { new: true, runValidators: true },
    )
      .populate("topicId", "chapterNo chapterNumber chapter topic unit bloomsFocus")
      .lean();

    if (!question) {
      throw createHttpError(404, "Question not found.");
    }

    res.json({ question });
  } catch (error) {
    next(error);
  }
}

export function getDefaultPreboardBlueprint(_req, res) {
  res.json({ blueprint: DEFAULT_PREBOARD_BLUEPRINT });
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
