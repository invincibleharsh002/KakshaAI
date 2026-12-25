import fs from "node:fs";
import path from "node:path";
import multer from "multer";
import { Router } from "express";
import {
  listPyqPapers,
  listServerBoardPaperLibrary,
  uploadPyqPaper,
} from "../controllers/papers.controller.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { requireDb } from "../middleware/requireDb.js";
import { env } from "../config/env.js";
import { PYQ_DATA_ROOT } from "../services/papers/pyq.service.js";

fs.mkdirSync(PYQ_DATA_ROOT, { recursive: true });

const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "application/json",
  "text/csv",
  "text/plain",
]);

const ALLOWED_EXTENSIONS = new Set([".pdf", ".json", ".csv"]);

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, callback) => callback(null, PYQ_DATA_ROOT),
    filename: (_req, file, callback) => {
      const baseName = path.basename(file.originalname || "paper");
      const safeName = baseName
        .replace(/[^a-zA-Z0-9_.-]/g, "_")
        .replace(/^\.+/, "")
        .slice(0, 120);
      callback(null, `${Date.now()}-${safeName || "pyq"}`);
    },
  }),
  limits: { fileSize: env.PYQ_MAX_UPLOAD_BYTES },
  fileFilter: (_req, file, callback) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(file.mimetype) || !ALLOWED_EXTENSIONS.has(ext)) {
      const error = new Error("Unsupported PYQ file type. Only PDF, JSON, and CSV files are allowed.");
      error.statusCode = 415;
      callback(error, false);
      return;
    }
    callback(null, true);
  },
});

const router = Router();

router.get("/library", requireAuth, listServerBoardPaperLibrary);
router.get("/pyq", requireAuth, listPyqPapers);
router.post("/pyq/upload", requireAuth, requireDb, upload.single("file"), uploadPyqPaper);

export default router;
