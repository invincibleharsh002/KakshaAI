import { Router } from "express";
import { searchKnowledge } from "../controllers/knowledge.controller.js";
import { requireDb } from "../middleware/requireDb.js";

const router = Router();

router.post("/search", requireDb, searchKnowledge);

export default router;
