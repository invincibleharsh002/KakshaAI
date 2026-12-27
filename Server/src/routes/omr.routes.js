import { Router } from "express";
import rateLimit from "express-rate-limit";
import {
  exportOmrResultsCsv,
  generateCustomOmrSheet,
  generateOmrSheet,
  getOmrAnalytics,
  getOmrAnswerKey,
  getOmrConfig,
  listOmrAssessments,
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

router.get("/omr/assessments", omrLimiter, requireDb, listOmrAssessments);
router.post("/omr/custom", omrLimiter, generateCustomOmrSheet);
router.post("/assessments/:id/omr", omrLimiter, requireDb, generateOmrSheet);
router.get("/assessments/:id/omr/key", omrLimiter, requireDb, getOmrAnswerKey);
router.get("/assessments/:id/omr/config", omrLimiter, requireDb, getOmrConfig);
router.post("/assessments/:id/omr/score", omrLimiter, requireDb, scoreOmrBatch);
router.get("/assessments/:id/omr/results.csv", omrLimiter, requireDb, exportOmrResultsCsv);
router.get("/assessments/:id/omr/analytics", omrLimiter, requireDb, getOmrAnalytics);

export default router;
