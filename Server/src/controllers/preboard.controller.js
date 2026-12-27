import { CBSE_MATH_STANDARD_BLUEPRINT } from "../config/cbseMathBlueprint.js";
import { CHAPTER_TEST_PRESETS } from "../config/chapterTestPresets.js";
import Question from "../models/Question.model.js";
import Topic from "../models/Topic.model.js";
import { createChapterAssessment } from "../services/assessment/chapterAssessment.service.js";
import {
  createPreboardAssessment,
  getPreboardAssessmentById,
} from "../services/assessment/preboard.service.js";
import { writeAudit } from "../services/audit/audit.service.js";
import { generateRagQuestions } from "../services/llm/questionGenerator.service.js";
import {
  chapterAssessmentSchema,
  createQuestionSchema,
  formatZodError,
  generateQuestionsSchema,
  listQuestionsQuerySchema,
  preboardBlueprintSchema,
  rejectQuestionSchema,
  updateQuestionSchema,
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
      .sort({ chapterNo: 1, topicKey: 1, createdAt: 1 })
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
      .populate("topicId", "topicKey chapterNo chapter topic unit bloomsFocus")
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
      chapterNo: topic.chapterNo,
      unit: topic.unit,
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
      "topicKey chapterNo chapter topic unit bloomsFocus",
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

export async function generateQuestions(req, res, next) {
  try {
    const parsed = generateQuestionsSchema.safeParse(req.body);
    if (!parsed.success) {
      throw createHttpError(400, formatZodError(parsed.error));
    }

    const result = await generateRagQuestions({
      ...parsed.data,
      actor: req.user?.id || "dev-user",
    });

    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
}

export async function updateQuestion(req, res, next) {
  try {
    const { id } = req.params;
    if (!validateObjectId(id)) {
      throw createHttpError(400, "Invalid question id.");
    }

    const parsed = updateQuestionSchema.safeParse(req.body);
    if (!parsed.success) {
      throw createHttpError(400, formatZodError(parsed.error));
    }

    const existing = await Question.findById(id).populate(
      "topicId",
      "topicKey chapterNo chapter topic unit bloomsFocus",
    );
    if (!existing) {
      throw createHttpError(404, "Question not found.");
    }

    const updates = parsed.data;
    if (updates.stem !== undefined) {
      existing.stem = updates.stem;
      existing.text = updates.stem;
    }
    if (updates.answerKey !== undefined) {
      existing.answerKey = updates.answerKey;
      existing.answer = updates.answerKey;
    }
    if (updates.options !== undefined) existing.options = updates.options;
    if (updates.solutionSteps !== undefined) existing.solutionSteps = updates.solutionSteps;
    if (updates.markingScheme !== undefined) existing.markingScheme = updates.markingScheme;
    if (updates.assertion !== undefined) existing.assertion = updates.assertion;
    if (updates.reason !== undefined) existing.reason = updates.reason;
    if (updates.caseStudy !== undefined) existing.caseStudy = updates.caseStudy;
    if (updates.alternative !== undefined) existing.alternative = updates.alternative;
    if (updates.figureSpec !== undefined) {
      existing.figureSpec = updates.figureSpec === null ? undefined : updates.figureSpec;
    }
    if (updates.competencyBased !== undefined) existing.competencyBased = updates.competencyBased;
    if (updates.difficulty !== undefined) existing.difficulty = updates.difficulty;
    if (updates.bloomLevel !== undefined) existing.bloomLevel = updates.bloomLevel;

    const quality = validateQuestionQuality(existing.toObject());
    existing.validationErrors = quality.errors;
    if (existing.status === "approved" && !quality.valid) {
      throw createHttpError(422, `Approved question must pass quality gate: ${quality.errors.join(" ")}`);
    }

    await existing.save();
    res.json({ question: existing.toObject() });
  } catch (error) {
    next(error);
  }
}

export async function rejectQuestion(req, res, next) {
  try {
    const { id } = req.params;
    if (!validateObjectId(id)) {
      throw createHttpError(400, "Invalid question id.");
    }

    const parsed = rejectQuestionSchema.safeParse(req.body || {});
    if (!parsed.success) {
      throw createHttpError(400, formatZodError(parsed.error));
    }

    const existing = await Question.findByIdAndUpdate(
      id,
      { status: "rejected", rejectionReason: parsed.data.reason },
      { new: true },
    )
      .populate("topicId", "topicKey chapterNo chapter topic unit bloomsFocus")
      .lean();

    if (!existing) {
      throw createHttpError(404, "Question not found.");
    }

    await writeAudit({
      action: "question.reject",
      entityType: "question",
      entityId: String(existing._id),
      actor: req.user?.id || "dev-user",
      metadata: { reason: parsed.data.reason },
    });

    res.json({ question: existing });
  } catch (error) {
    next(error);
  }
}

export function listChapterTestPresets(_req, res) {
  res.json({ presets: Object.values(CHAPTER_TEST_PRESETS) });
}

export async function generateChapterAssessment(req, res, next) {
  try {
    const parsed = chapterAssessmentSchema.safeParse(req.body);
    if (!parsed.success) {
      throw createHttpError(400, formatZodError(parsed.error));
    }

    const result = await createChapterAssessment(parsed.data);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
}
