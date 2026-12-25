import { search } from "../services/retrieval.service.js";
import {
  formatZodError,
  knowledgeSearchSchema,
} from "../validators/knowledge.validator.js";

export async function searchKnowledge(req, res, next) {
  try {
    const parsed = knowledgeSearchSchema.safeParse(req.body);
    if (!parsed.success) {
      const error = new Error(formatZodError(parsed.error));
      error.statusCode = 400;
      throw error;
    }

    const { query, chapterNo, topK } = parsed.data;
    const { results, retrievalPath } = await search(query, {
      chapterNo,
      topK,
    });

    return res.json({
      query,
      chapterNo: chapterNo ?? null,
      topK,
      retrievalPath,
      total: results.length,
      results: results.map((item) => ({
        id: item.id,
        chapterNo: item.chapterNo,
        chapter: item.chapter,
        heading: item.heading,
        text: item.text,
        score: item.score,
      })),
    });
  } catch (error) {
    return next(error);
  }
}
