import { Router } from "express";
import {
  generateSamplePaper,
  getSamplePaper,
  patchSamplePaper,
} from "../controllers/papers.controller.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { requireDb } from "../middleware/requireDb.js";

const router = Router();

router.post("/generate", requireAuth, requireDb, generateSamplePaper);
router.get("/:id", requireAuth, requireDb, getSamplePaper);
router.patch("/:id", requireAuth, requireDb, patchSamplePaper);

export default router;
