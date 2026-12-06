import {
  CLASS_10_MATHS_CHAPTERS,
  getSeedTopicsForChapter,
} from "../constants/ncertCatalog.js";
import Topic from "../models/Topic.model.js";
import {
  ingestAllCorpusPdfs,
  ingestCorpusPdf,
  listCorpusStatus,
  searchCurriculumChunks,
} from "../services/rag/curriculumRag.service.js";
import {
  formatZodError,
  ingestCorpusSchema,
  seedTopicsSchema,
  topicCreateSchema,
  topicUpdateSchema,
  validateObjectId,
} from "../validators/curriculum.validator.js";

function createHttpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

export async function listTopics(req, res, next) {
  try {
    const filter = {};
    if (req.query.board) filter.board = String(req.query.board);
    if (req.query.classLevel) filter.classLevel = String(req.query.classLevel);
    if (req.query.subject) filter.subject = String(req.query.subject);
    if (req.query.chapterNumber) {
      const parsedChapter = Number(req.query.chapterNumber);
      if (!Number.isInteger(parsedChapter) || parsedChapter < 1) {
        throw createHttpError(400, "chapterNumber must be a positive integer.");
      }
      filter.chapterNumber = parsedChapter;
    }

    const topics = await Topic.find(filter)
      .sort({ chapterNumber: 1, weightage: -1, createdAt: 1 })
      .lean();

    const totalWeightage = topics.reduce(
      (sum, item) => sum + (Number(item.weightage) || 0),
      0,
    );

    res.json({
      topics,
      summary: {
        count: topics.length,
        totalWeightage,
        isBalanced: topics.length > 0 && Math.round(totalWeightage) === 100,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function createTopic(req, res, next) {
  try {
    const parsed = topicCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      throw createHttpError(400, formatZodError(parsed.error));
    }

    const topic = await Topic.create(parsed.data);
    res.status(201).json({ topic });
  } catch (error) {
    next(error);
  }
}

export async function updateTopic(req, res, next) {
  try {
    const { id } = req.params;
    if (!validateObjectId(id)) {
      throw createHttpError(400, "Invalid topic id.");
    }

    const parsed = topicUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      throw createHttpError(400, formatZodError(parsed.error));
    }

    const topic = await Topic.findByIdAndUpdate(id, parsed.data, {
      new: true,
      runValidators: true,
    }).lean();

    if (!topic) {
      throw createHttpError(404, "Topic not found.");
    }

    res.json({ topic });
  } catch (error) {
    next(error);
  }
}

export async function deleteTopic(req, res, next) {
  try {
    const { id } = req.params;
    if (!validateObjectId(id)) {
      throw createHttpError(400, "Invalid topic id.");
    }

    const deleted = await Topic.findByIdAndDelete(id).lean();
    if (!deleted) {
      throw createHttpError(404, "Topic not found.");
    }

    res.json({ deletedId: id });
  } catch (error) {
    next(error);
  }
}

export async function seedTopics(req, res, next) {
  try {
    const parsed = seedTopicsSchema.safeParse(req.body || {});
    if (!parsed.success) {
      throw createHttpError(400, formatZodError(parsed.error));
    }

    const targetChapters = parsed.data.all
      ? CLASS_10_MATHS_CHAPTERS.map((c) => c.number)
      : [parsed.data.chapterNumber || 4];

    const candidates = targetChapters.flatMap((chapterNo) =>
      getSeedTopicsForChapter(chapterNo),
    );

    let insertedCount = 0;
    for (const candidate of candidates) {
      const existing = await Topic.findOne({
        board: candidate.board,
        classLevel: candidate.classLevel,
        subject: candidate.subject,
        chapterNumber: candidate.chapterNumber,
        topic: candidate.topic,
      }).lean();

      if (!existing) {
        await Topic.create(candidate);
        insertedCount += 1;
      }
    }

    res.status(insertedCount > 0 ? 201 : 200).json({
      insertedCount,
      chaptersProcessed: targetChapters,
    });
  } catch (error) {
    next(error);
  }
}

export async function getCorpusStatus(req, res, next) {
  try {
    const status = await listCorpusStatus({
      subject: req.query.subject ? String(req.query.subject) : undefined,
      chapterNumber: req.query.chapterNumber,
    });
    res.json(status);
  } catch (error) {
    next(error);
  }
}

export async function ingestCorpus(req, res, next) {
  try {
    const parsed = ingestCorpusSchema.safeParse(req.body || {});
    if (!parsed.success) {
      throw createHttpError(400, formatZodError(parsed.error));
    }

    if (parsed.data.all) {
      const summary = await ingestAllCorpusPdfs();
      return res.status(201).json(summary);
    }

    const result = await ingestCorpusPdf(parsed.data.relativePath);
    return res.status(201).json(result);
  } catch (error) {
    return next(error);
  }
}

export async function searchChunks(req, res, next) {
  try {
    const result = await searchCurriculumChunks({
      subject: req.query.subject ? String(req.query.subject) : undefined,
      chapterNumber: req.query.chapterNumber,
      relativePath: req.query.relativePath
        ? String(req.query.relativePath)
        : undefined,
      query: req.query.q ? String(req.query.q) : "",
      limit: req.query.limit,
    });

    res.json(result);
  } catch (error) {
    next(error);
  }
}
