import fs from "node:fs";
import multer from "multer";
import { Router } from "express";
import {
  listPyqPapers,
  uploadPyqPaper,
} from "../controllers/papers.controller.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { requireDb } from "../middleware/requireDb.js";
import { env } from "../config/env.js";
import { PYQ_DATA_ROOT } from "../services/papers/pyq.service.js";

fs.mkdirSync(PYQ_DATA_ROOT, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, callback) => callback(null, PYQ_DATA_ROOT),
    filename: (_req, file, callback) => {
      const safeName = file.originalname.replace(/[^a-zA-Z0-9_.-]/g, "_");
      callback(null, `${Date.now()}-${safeName}`);
    },
  }),
  limits: { fileSize: env.PYQ_MAX_UPLOAD_BYTES },
  fileFilter: (_req, file, callback) => {
    const allowed = [
      "application/pdf",
      "application/json",
      "text/csv",
      "text/plain",
    ];
    if (!allowed.includes(file.mimetype)) {
      const error = new Error("Unsupported PYQ file type.");
      error.statusCode = 415;
      callback(error, false);
      return;
    }
    callback(null, true);
  },
});

const router = Router();

router.get("/pyq", requireAuth, requireDb, listPyqPapers);
router.post("/pyq/upload", requireAuth, requireDb, upload.single("file"), uploadPyqPaper);

export default router;
