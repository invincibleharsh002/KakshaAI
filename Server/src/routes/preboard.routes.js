import { Router } from "express";
import rateLimit from "express-rate-limit";
import {
  approveQuestion,
  createQuestion,
  generateChapterAssessment,
  generatePreboardPaper,
  generateQuestions,
  getDefaultPreboardBlueprint,
  getPreboardAssessment,
  listChapterTestPresets,
  listQuestions,
  listTopics,
  rejectQuestion,
  updateQuestion,
} from "../controllers/preboard.controller.js";
import { requireDb } from "../middleware/requireDb.js";

const router = Router();

const generateQuestionsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    message: "Too many question generation requests. Please wait a few minutes and try again.",
  },
});

router.get("/topics", requireDb, listTopics);

router.get("/questions", requireDb, listQuestions);
router.post("/questions", requireDb, createQuestion);
router.post("/questions/generate", generateQuestionsLimiter, requireDb, generateQuestions);
router.patch("/questions/:id", requireDb, updateQuestion);
router.patch("/questions/:id/approve", requireDb, approveQuestion);
router.patch("/questions/:id/reject", requireDb, rejectQuestion);

router.get("/assessments/preboard/default-blueprint", getDefaultPreboardBlueprint);
router.post("/assessments/preboard", requireDb, generatePreboardPaper);
router.get("/assessments/chapter/presets", listChapterTestPresets);
router.post("/assessments/chapter", requireDb, generateChapterAssessment);
router.get("/assessments/:id", requireDb, getPreboardAssessment);

export default router;
