import mongoose from "mongoose";
import { connectDB } from "../src/config/db.js";
import { evaluatePaperConformance } from "../src/services/assessment/paperConformance.service.js";
import { getPreboardAssessmentById } from "../src/services/assessment/preboard.service.js";
import { validateObjectId } from "../src/validators/preboard.validator.js";

async function main() {
  const assessmentId = process.argv[2];
  if (!assessmentId || !validateObjectId(assessmentId)) {
    console.error("Usage: npm run check:paper <assessmentId>");
    process.exitCode = 1;
    return;
  }

  await connectDB();

  const data = await getPreboardAssessmentById(assessmentId);
  if (!data?.paper) {
    console.error(`[check:paper] Assessment not found: ${assessmentId}`);
    process.exitCode = 1;
    return;
  }

  const report = evaluatePaperConformance(data.paper);

  console.info(`\n=== CBSE Class X Mathematics (Standard) Conformance Report ===`);
  console.info(`Assessment: ${data.assessment.title} (${assessmentId})`);
  console.info(
    `Result: ${report.passed ? "PASS" : "FAIL"} (${report.passedCount}/${report.totalChecks} checks passed)\n`,
  );

  for (const check of report.checks) {
    const icon = check.passed ? "[PASS]" : "[FAIL]";
    console.info(`${icon} ${check.name}`);
    console.info(`       ${check.details}`);
  }

  if (!report.passed) {
    process.exitCode = 1;
  }
}

main()
  .catch((error) => {
    console.error(`[check:paper] Error: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });
