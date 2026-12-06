import mongoose from "mongoose";
import { connectDB } from "../src/config/db.js";
import { ingestAllCorpusPdfs, ingestCorpusPdf } from "../src/services/rag/curriculumRag.service.js";

const targetPath = process.argv[2];

try {
  await connectDB();

  if (targetPath) {
    const result = await ingestCorpusPdf(targetPath);
    console.info("Ingested PDF:", result);
  } else {
    const result = await ingestAllCorpusPdfs();
    console.info(
      `Ingested ${result.filesProcessed} files (${result.totalChunksStored} chunks stored).`,
    );
  }
} catch (error) {
  console.error("NCERT ingestion failed:", error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
