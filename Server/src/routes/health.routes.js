import { Router } from "express";
import mongoose from "mongoose";

const router = Router();

router.get("/health", (_req, res) => {
  const isDbConnected = mongoose.connection.readyState === 1;
  const status = isDbConnected ? "ok" : "degraded";

  res.status(isDbConnected ? 200 : 503).json({
    status,
    db: isDbConnected ? "connected" : "disconnected",
    checks: {
      api: "up",
      database: isDbConnected ? "connected" : "disconnected",
    },
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

export default router;
