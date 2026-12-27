import cors from "cors";
import express from "express";
import mongoSanitize from "express-mongo-sanitize";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import morgan from "morgan";
import curriculumRoutes from "./routes/curriculum.routes.js";
import healthRoutes from "./routes/health.routes.js";
import knowledgeRoutes from "./routes/knowledge.routes.js";
import omrRoutes from "./routes/omr.routes.js";
import papersRoutes from "./routes/papers.routes.js";
import preboardRoutes from "./routes/preboard.routes.js";
import samplePapersRoutes from "./routes/samplePapers.routes.js";
import { env } from "./config/env.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";

const app = express();

app.use(helmet());
app.use(cors({ origin: env.CLIENT_URL }));
app.use(express.json({ limit: "1mb" }));
app.use(mongoSanitize());
app.use(morgan("dev"));

app.use(
  "/api",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 100,
    standardHeaders: "draft-7",
    legacyHeaders: false,
  }),
);
app.use("/api", healthRoutes);
app.use("/api/curriculum", curriculumRoutes);
app.use("/api/knowledge", knowledgeRoutes);
app.use("/api/papers", papersRoutes);
app.use("/api/sample-papers", samplePapersRoutes);
app.use("/api", preboardRoutes);
app.use("/api", omrRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
