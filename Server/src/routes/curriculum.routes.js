import { Router } from "express";
import {
  createTopic,
  deleteTopic,
  getCorpusStatus,
  ingestCorpus,
  listTopics,
  searchChunks,
  seedTopics,
  updateTopic,
} from "../controllers/curriculum.controller.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { requireDb } from "../middleware/requireDb.js";

const router = Router();

router.get("/topics", requireDb, listTopics);
router.post("/topics", requireAuth, requireDb, createTopic);
router.post("/topics/seed", requireAuth, requireDb, seedTopics);
router.patch("/topics/:id", requireAuth, requireDb, updateTopic);
router.delete("/topics/:id", requireAuth, requireDb, deleteTopic);

router.get("/corpus", getCorpusStatus);
router.post("/corpus/ingest", requireAuth, requireDb, ingestCorpus);
router.get("/chunks/search", searchChunks);

export default router;
