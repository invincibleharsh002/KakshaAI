import { Router } from "express";
import {
  approveQuestion,
  createQuestion,
  generatePreboardPaper,
  getDefaultPreboardBlueprint,
  listQuestions,
  listTopics,
} from "../controllers/preboard.controller.js";
import { requireDb } from "../middleware/requireDb.js";

const router = Router();

router.get("/topics", requireDb, listTopics);

router.get("/questions", requireDb, listQuestions);
router.post("/questions", requireDb, createQuestion);
router.patch("/questions/:id/approve", requireDb, approveQuestion);

router.get("/assessments/preboard/default-blueprint", getDefaultPreboardBlueprint);
router.post("/assessments/preboard", requireDb, generatePreboardPaper);

export default router;
