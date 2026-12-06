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
import { requireDb } from "../middleware/requireDb.js";

const router = Router();

router.get("/topics", requireDb, listTopics);
router.post("/topics", requireDb, createTopic);
router.post("/topics/seed", requireDb, seedTopics);
router.patch("/topics/:id", requireDb, updateTopic);
router.delete("/topics/:id", requireDb, deleteTopic);

router.get("/corpus", getCorpusStatus);
router.post("/corpus/ingest", requireDb, ingestCorpus);
router.get("/chunks/search", searchChunks);

export default router;
