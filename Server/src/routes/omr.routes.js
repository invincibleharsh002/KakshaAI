import { Router } from "express";
import rateLimit from "express-rate-limit";
import {
  exportOmrResultsCsv,
  generateOmrSheet,
  getOmrAnalytics,
  getOmrAnswerKey,
  getOmrConfig,
  scoreOmrBatch,
} from "../controllers/omr.controller.js";
import { requireDb } from "../middleware/requireDb.js";

const router = Router();

const omrLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { message: "Too many OMR requests. Please wait before retrying." },
});

router.post("/assessments/:id/omr", omrLimiter, requireDb, generateOmrSheet);
router.get("/assessments/:id/omr/key", omrLimiter, requireDb, getOmrAnswerKey);
router.get("/assessments/:id/omr/config", omrLimiter, requireDb, getOmrConfig);
router.post("/assessments/:id/omr/score", omrLimiter, requireDb, scoreOmrBatch);
router.get("/assessments/:id/omr/results.csv", omrLimiter, requireDb, exportOmrResultsCsv);
router.get("/assessments/:id/omr/analytics", omrLimiter, requireDb, getOmrAnalytics);

export default router;
