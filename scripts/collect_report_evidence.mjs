#!/usr/bin/env node
/**
 * KakshaAI — Sanitized Evidence Bundle Collector for Project Progress Reports
 *
 * Security & Privacy Guarantees:
 * - Never reads, logs, or exports .env values, API keys, DB URIs, tokens, or passwords.
 * - Never exports student PII, student names, local OS usernames, or raw NCERT / board PDF text.
 * - Outputs only aggregate counts, pass/fail statuses, git metadata, and sanitized logs.
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const SERVER_DIR = path.join(REPO_ROOT, "Server");
const REPORTS_DIR = path.join(REPO_ROOT, "reports");

const EXCLUDED_DIRS = new Set([
  "node_modules",
  ".git",
  "dist",
  "build",
  ".vite",
  "coverage",
  ".next",
  "uploads",
]);

const EXCLUDED_REL_PREFIXES = [
  "data/ncert-chunks",
  "data/pyqs",
  "Server/data/ncert",
  "server/data/ncert",
];

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function sanitizeText(raw) {
  const escapedRoot = REPO_ROOT.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const escapedRootFwd = REPO_ROOT.replaceAll("\\", "/").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return String(raw || "")
    .replace(/mongodb(\+srv)?:\/\/[^\s"'`]+/gi, "[REDACTED_MONGO_URI]")
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, "[REDACTED_API_KEY]")
    .replace(/(GEMINI_API_KEY|JWT_SECRET|MONGO_URI|PASSWORD|TOKEN)\s*=\s*[^\r\n]+/gi, "$1=[REDACTED]")
    .replace(new RegExp(`file:///${escapedRootFwd}`, "gi"), "<REPO_ROOT>")
    .replace(new RegExp(`\\\\\\\\\\?\\\\${escapedRoot}`, "gi"), "<REPO_ROOT>")
    .replace(new RegExp(escapedRoot, "gi"), "<REPO_ROOT>")
    .replace(/([A-Za-z]:\\Users\\)[^\\/\s]+/gi, "$1<USER>");
}

function runCmd(command, args, cwd = REPO_ROOT) {
  const isWin = process.platform === "win32";
  const cmd = isWin && command === "npm" ? "npm.cmd" : command;
  const res = spawnSync(cmd, args, {
    cwd,
    encoding: "utf8",
    maxBuffer: 10 * 1024 * 1024,
    shell: false,
  });
  return {
    status: res.status ?? 1,
    stdout: sanitizeText(res.stdout || ""),
    stderr: sanitizeText(res.stderr || ""),
  };
}

// 1. Clean File Tree -> reports/clean_files.txt
function generateCleanFileTree() {
  const lines = [];

  function walk(dirPath, prefix = "") {
    const entries = fs
      .readdirSync(dirPath, { withFileTypes: true })
      .filter((entry) => {
        if (entry.name.startsWith(".env") && entry.name !== ".env.example") return false;
        if (entry.isDirectory() && EXCLUDED_DIRS.has(entry.name)) return false;
        if (!entry.isDirectory() && entry.name.toLowerCase().endsWith(".pdf")) return false;
        const rel = path.relative(REPO_ROOT, path.join(dirPath, entry.name)).replaceAll("\\", "/");
        if (EXCLUDED_REL_PREFIXES.some((p) => rel === p || rel.startsWith(`${p}/`))) return false;
        return true;
      })
      .sort((a, b) => {
        if (a.isDirectory() !== b.isDirectory()) return a.isDirectory() ? -1 : 1;
        return a.name.localeCompare(b.name);
      });

    entries.forEach((entry, idx) => {
      const isLast = idx === entries.length - 1;
      const connector = isLast ? "└── " : "├── ";
      lines.push(`${prefix}${connector}${entry.name}${entry.isDirectory() ? "/" : ""}`);
      if (entry.isDirectory()) {
        walk(path.join(dirPath, entry.name), `${prefix}${isLast ? "    " : "│   "}`);
      }
    });
  }

  lines.push(`${path.basename(REPO_ROOT)}/`);
  walk(REPO_ROOT);

  const outPath = path.join(REPORTS_DIR, "clean_files.txt");
  fs.writeFileSync(outPath, `${lines.join("\n")}\n`, "utf8");
  return { outPath, lineCount: lines.length };
}

// 2. Git Summary -> reports/git_summary.txt
function generateGitSummary() {
  const branch = runCmd("git", ["rev-parse", "--abbrev-ref", "HEAD"]).stdout.trim();
  const head = runCmd("git", ["rev-parse", "--short", "HEAD"]).stdout.trim();
  const commitCount = runCmd("git", ["rev-list", "--count", "HEAD"]).stdout.trim();
  const statusShort = runCmd("git", ["status", "--short"]).stdout
    .split(/\r?\n/)
    .filter((l) => l.trim() && !/\.env(\.|$)/i.test(l))
    .join("\n");
  const recentCommits = runCmd("git", ["log", "-n", "15", "--oneline", "--decorate"]).stdout.trim();

  const content = [
    "=== KakshaAI Git Summary ===",
    `Generated At : ${new Date().toISOString()}`,
    `Branch       : ${branch}`,
    `HEAD         : ${head}`,
    `Total Commits: ${commitCount}`,
    "",
    "--- Working Tree Status (sanitized) ---",
    statusShort || "(clean working tree)",
    "",
    "--- Recent 15 Commits ---",
    recentCommits || "(no commits)",
    "",
  ].join("\n");

  const outPath = path.join(REPORTS_DIR, "git_summary.txt");
  fs.writeFileSync(outPath, content, "utf8");
  return { outPath, branch, head, commitCount: Number(commitCount) || 0 };
}

// 3. Server Unit Tests -> reports/jest_results.txt
function runServerTests() {
  const unitDir = path.join(SERVER_DIR, "tests", "unit");
  const testFiles = fs
    .readdirSync(unitDir)
    .filter((f) => f.endsWith(".test.js"))
    .sort()
    .map((f) => path.join("tests", "unit", f));

  const res = runCmd(process.execPath, ["--test", ...testFiles], SERVER_DIR);
  const combined = [
    "=== KakshaAI Server Test Run (node --test tests/unit/*.test.js) ===",
    `Generated At: ${new Date().toISOString()}`,
    `Exit Code   : ${res.status}`,
    "",
    res.stdout.trim(),
    res.stderr.trim() ? `\n--- stderr ---\n${res.stderr.trim()}` : "",
    "",
  ].join("\n");

  const outPath = path.join(REPORTS_DIR, "jest_results.txt");
  fs.writeFileSync(outPath, combined, "utf8");

  const passMatch = res.stdout.match(/pass\s+(\d+)/i);
  const failMatch = res.stdout.match(/fail\s+(\d+)/i);
  const totalMatch = res.stdout.match(/tests\s+(\d+)/i);
  return {
    outPath,
    exitCode: res.status,
    total: totalMatch ? Number(totalMatch[1]) : null,
    passed: passMatch ? Number(passMatch[1]) : null,
    failed: failMatch ? Number(failMatch[1]) : null,
  };
}

// 4a. OMR Self-Test
function runOmrSelftest() {
  const scriptPath = path.join(SERVER_DIR, "scripts", "omrSelftest.js");
  if (!fs.existsSync(scriptPath)) {
    return { present: false, status: "not_present" };
  }
  const res = runCmd(process.execPath, ["scripts/omrSelftest.js"], SERVER_DIR);
  const text = res.stdout;
  const pickPct = (label) => {
    const m = text.match(new RegExp(`${label}[^\\n]*\\((\\d+(?:\\.\\d+)?)%\\)`, "i"));
    return m ? Number(m[1]) : null;
  };
  return {
    present: true,
    exitCode: res.status,
    passed: res.status === 0 && /Target.*:\s*PASS/i.test(text),
    bubbleAccuracyPercent: pickPct("Bubble classification"),
    questionAccuracyPercent: pickPct("Question classification"),
    rollDigitAccuracyPercent: pickPct("Roll digit decode"),
    fullRollAccuracyPercent: pickPct("Full 6-digit roll decode"),
    setCodeAccuracyPercent: pickPct("Set code decode"),
  };
}

// 4b. Database / Audit / Conformance Metrics -> reports/measured_results.json + .md
async function collectMeasuredResults(gitInfo, testInfo, omrInfo) {
  const toUrl = (rel) => pathToFileURL(path.join(SERVER_DIR, rel)).href;

  const { default: mongoose } = await import(toUrl("node_modules/mongoose/index.js"));
  const { connectDB } = await import(toUrl("src/config/db.js"));
  const { default: Topic } = await import(toUrl("src/models/Topic.model.js"));
  const { default: Chunk } = await import(toUrl("src/models/Chunk.model.js"));
  const { default: Question } = await import(toUrl("src/models/Question.model.js"));
  const { default: Assessment } = await import(toUrl("src/models/Assessment.model.js"));
  const { default: AuditLog } = await import(toUrl("src/models/AuditLog.model.js"));
  const { evaluatePaperConformance } = await import(
    toUrl("src/services/assessment/paperConformance.service.js")
  );
  const {
    assemblePreboardFromPool,
    getPreboardAssessmentById,
  } = await import(toUrl("src/services/assessment/preboard.service.js"));
  const { CBSE_MATH_STANDARD_BLUEPRINT } = await import(
    toUrl("src/config/cbseMathBlueprint.js")
  );
  const { SEED_QUESTIONS } = await import(toUrl("src/seed/curriculum.js"));
  const { validateQuestionQuality } = await import(
    toUrl("src/validators/questionQuality.validator.js")
  );

  let dbConnected = false;
  try {
    await connectDB();
    dbConnected = mongoose.connection.readyState === 1;
  } catch {
    dbConnected = false;
  }

  const metrics = {
    meta: {
      project: "KakshaAI — CBSE Class X Mathematics (Standard)",
      generatedAt: new Date().toISOString(),
      gitHead: gitInfo.head,
      gitBranch: gitInfo.branch,
      commitCount: gitInfo.commitCount,
      dbConnected,
    },
    tests: {
      runner: "Server npm test (node --test)",
      exitCode: testInfo.exitCode,
      total: testInfo.total,
      passed: testInfo.passed,
      failed: testInfo.failed,
    },
    knowledgeBase: {
      chaptersIngestedCount: 0,
      chaptersIngested: [],
      totalChunks: 0,
      chunksWithTopicId: 0,
      chunksWithoutTopicId: 0,
    },
    questionBank: {
      totalQuestions: 0,
      byStatus: {},
      bySource: {},
      generatedCount: 0,
      approvedCount: 0,
      rejectedCount: 0,
      draftCount: 0,
      invalidCount: 0,
      withFiguresCount: 0,
      validatorPassRatePercent: null,
      topRejectionReasons: [],
      teacherEditedCount: 0,
      teacherEditRatePercent: null,
    },
    mappingAudit: {
      totalTopics: 0,
      topicsWithoutChunks: 0,
      unmappedChunks: 0,
      mismatchedQuestions: 0,
    },
    conformanceCheck: {
      source: "none",
      assessmentId: null,
      passed: false,
      totalChecks: 0,
      passedChecks: 0,
      failedChecks: [],
      summary: null,
    },
    omrSelfTest: omrInfo,
  };

  if (dbConnected) {
    // Knowledge Base & Mapping Audit
    const [topics, chunks, questions, auditLogs] = await Promise.all([
      Topic.find({}).select("_id chapterNo topicKey").lean(),
      Chunk.find({}).select("_id chapterNo topicId").lean(),
      Question.find({})
        .select("_id status source chapterNo topicId validationErrors rejectionReason figureSpec caseStudy.figureSpec")
        .lean(),
      AuditLog.find({
        action: {
          $in: [
            "question.generate",
            "question.approve",
            "question.reject",
            "question.edit",
            "question.update",
          ],
        },
      })
        .select("action entityId metadata")
        .lean(),
    ]);

    const topicById = new Map(topics.map((t) => [String(t._id), t]));
    const topicIdsWithChunks = new Set();
    const chaptersIngestedSet = new Set();
    let chunksWithTopicId = 0;

    for (const c of chunks) {
      if (Number.isInteger(c.chapterNo) && c.chapterNo >= 1 && c.chapterNo <= 14) {
        chaptersIngestedSet.add(c.chapterNo);
      }
      if (c.topicId && topicById.has(String(c.topicId))) {
        chunksWithTopicId += 1;
        topicIdsWithChunks.add(String(c.topicId));
      }
    }

    metrics.knowledgeBase = {
      chaptersIngestedCount: chaptersIngestedSet.size,
      chaptersIngested: [...chaptersIngestedSet].sort((a, b) => a - b),
      totalChunks: chunks.length,
      chunksWithTopicId,
      chunksWithoutTopicId: chunks.length - chunksWithTopicId,
    };

    // Question bank & validator metrics
    const byStatus = {};
    const bySource = {};
    const rejectionReasonCounts = new Map();
    let mismatchedQuestions = 0;
    let withFiguresCount = 0;

    for (const q of questions) {
      byStatus[q.status] = (byStatus[q.status] || 0) + 1;
      bySource[q.source] = (bySource[q.source] || 0) + 1;
      if (q.figureSpec?.type || q.caseStudy?.figureSpec?.type) withFiguresCount += 1;

      const t = q.topicId ? topicById.get(String(q.topicId)) : null;
      if (!t || Number(t.chapterNo) !== Number(q.chapterNo)) {
        mismatchedQuestions += 1;
      }

      if (q.status === "rejected" || q.status === "invalid") {
        const reasons = [
          ...(Array.isArray(q.validationErrors) ? q.validationErrors : []),
          ...(q.rejectionReason ? [q.rejectionReason] : []),
        ];
        if (reasons.length === 0) reasons.push("unspecified_rejection");
        for (const r of reasons) {
          const clean = String(r).slice(0, 120);
          rejectionReasonCounts.set(clean, (rejectionReasonCounts.get(clean) || 0) + 1);
        }
      }
    }

    const generatedCount = (bySource.llm || 0) + (bySource.rag || 0) + (bySource.gemini || 0);
    const evaluatedTotal = questions.length;
    const passingCount = (byStatus.approved || 0) + (byStatus.draft || 0);
    const validatorPassRatePercent =
      evaluatedTotal > 0 ? Number(((passingCount / evaluatedTotal) * 100).toFixed(2)) : null;

    const editedEntityIds = new Set(
      auditLogs
        .filter((a) => a.action === "question.edit" || a.action === "question.update")
        .map((a) => String(a.entityId || ""))
        .filter(Boolean),
    );
    const editDenominator = generatedCount > 0 ? generatedCount : evaluatedTotal;
    const teacherEditRatePercent =
      editDenominator > 0
        ? Number(((editedEntityIds.size / editDenominator) * 100).toFixed(2))
        : null;

    metrics.questionBank = {
      totalQuestions: questions.length,
      byStatus,
      bySource,
      generatedCount,
      approvedCount: byStatus.approved || 0,
      rejectedCount: byStatus.rejected || 0,
      draftCount: byStatus.draft || 0,
      invalidCount: byStatus.invalid || 0,
      withFiguresCount,
      validatorPassRatePercent,
      topRejectionReasons: [...rejectionReasonCounts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([reason, count]) => ({ reason, count })),
      teacherEditedCount: editedEntityIds.size,
      teacherEditRatePercent,
    };

    metrics.mappingAudit = {
      totalTopics: topics.length,
      topicsWithoutChunks: topics.filter((t) => !topicIdsWithChunks.has(String(t._id))).length,
      unmappedChunks: chunks.length - chunksWithTopicId,
      mismatchedQuestions,
    };

    // Conformance check on latest saved 80-mark preboard paper (or latest assessment)
    const latestAssessment =
      (await Assessment.findOne({ totalMarks: 80 }).sort({ createdAt: -1 }).select("_id").lean()) ||
      (await Assessment.findOne({}).sort({ createdAt: -1 }).select("_id").lean());

    if (latestAssessment) {
      const loaded = await getPreboardAssessmentById(latestAssessment._id);
      if (loaded?.paper) {
        const conf = evaluatePaperConformance(loaded.paper);
        metrics.conformanceCheck = {
          source: "mongodb_latest_assessment",
          assessmentId: String(latestAssessment._id),
          passed: conf.passed,
          totalChecks: conf.checks.length,
          passedChecks: conf.checks.filter((c) => c.passed).length,
          failedChecks: conf.checks.filter((c) => !c.passed).map((c) => ({ name: c.name, details: c.details })),
          summary: conf.summary,
        };
      }
    }

    await mongoose.disconnect();
  } else {
    // Safe offline fallback using seed bank + in-memory preboard assembler
    let seedPassed = 0;
    for (const q of SEED_QUESTIONS) {
      if (validateQuestionQuality(q).valid) seedPassed += 1;
    }
    const syntheticPool = SEED_QUESTIONS.map((q, idx) => ({
      ...q,
      _id: `seed-${idx + 1}`,
      status: "approved",
    }));
    const assembled = assemblePreboardFromPool(CBSE_MATH_STANDARD_BLUEPRINT, syntheticPool);
    const conf = evaluatePaperConformance(assembled.paper);

    metrics.questionBank.totalQuestions = SEED_QUESTIONS.length;
    metrics.questionBank.approvedCount = seedPassed;
    metrics.questionBank.withFiguresCount = SEED_QUESTIONS.filter(
      (q) => q.figureSpec?.type || q.caseStudy?.figureSpec?.type,
    ).length;
    metrics.questionBank.validatorPassRatePercent = Number(
      ((seedPassed / Math.max(1, SEED_QUESTIONS.length)) * 100).toFixed(2),
    );
    metrics.conformanceCheck = {
      source: "offline_seed_fallback",
      assessmentId: null,
      passed: conf.passed,
      totalChecks: conf.checks.length,
      passedChecks: conf.checks.filter((c) => c.passed).length,
      failedChecks: conf.checks.filter((c) => !c.passed).map((c) => ({ name: c.name, details: c.details })),
      summary: conf.summary,
    };
  }

  const jsonPath = path.join(REPORTS_DIR, "measured_results.json");
  fs.writeFileSync(jsonPath, `${JSON.stringify(metrics, null, 2)}\n`, "utf8");

  const mdLines = [
    "# KakshaAI — Measured Results Summary (Sanitized)",
    "",
    `- **Generated:** ${metrics.meta.generatedAt}`,
    `- **Git HEAD:** \`${metrics.meta.gitHead}\` (${metrics.meta.gitBranch}, ${metrics.meta.commitCount} commits)`,
    `- **Database:** ${metrics.meta.dbConnected ? "Connected (live MongoDB)" : "Offline (seed fallback)"}`,
    "",
    "| Metric | Measured Value |",
    "| --- | --- |",
    `| Server Unit Tests (\`npm test\`) | ${metrics.tests.passed ?? "?"}/${metrics.tests.total ?? "?"} passed (exit ${metrics.tests.exitCode}) |`,
    `| NCERT Chapters Ingested (1–14) | ${metrics.knowledgeBase.chaptersIngestedCount} / 14 |`,
    `| NCERT Chunks Stored | ${metrics.knowledgeBase.totalChunks} (${metrics.knowledgeBase.chunksWithTopicId} mapped, ${metrics.knowledgeBase.chunksWithoutTopicId} unmapped) |`,
    `| Question Bank Total | ${metrics.questionBank.totalQuestions} (${metrics.questionBank.approvedCount} approved, ${metrics.questionBank.draftCount} draft, ${metrics.questionBank.rejectedCount} rejected, ${metrics.questionBank.invalidCount} invalid) |`,
    `| Figure-Based Questions | ${metrics.questionBank.withFiguresCount} |`,
    `| Validator Pass Rate | ${metrics.questionBank.validatorPassRatePercent ?? "N/A"}% |`,
    `| Teacher Edit Rate | ${metrics.questionBank.teacherEditRatePercent ?? "N/A"}% (${metrics.questionBank.teacherEditedCount} edited) |`,
    `| Mapping Audit (Topics / Unmapped Chunks / Mismatched Qs) | ${metrics.mappingAudit.totalTopics} topics (${metrics.mappingAudit.topicsWithoutChunks} without chunks) / ${metrics.mappingAudit.unmappedChunks} unmapped chunks / ${metrics.mappingAudit.mismatchedQuestions} mismatched Qs |`,
    `| Pre-Board Conformance Check | ${metrics.conformanceCheck.passed ? "PASS" : "FAIL"} (${metrics.conformanceCheck.passedChecks}/${metrics.conformanceCheck.totalChecks} checks; source: ${metrics.conformanceCheck.source}) |`,
    `| OMR Reader Self-Test | ${metrics.omrSelfTest.passed ? "PASS" : "FAIL"} (Bubble: ${metrics.omrSelfTest.bubbleAccuracyPercent ?? "N/A"}%, Roll: ${metrics.omrSelfTest.fullRollAccuracyPercent ?? "N/A"}%) |`,
    "",
  ];
  const mdPath = path.join(REPORTS_DIR, "measured_results.md");
  fs.writeFileSync(mdPath, mdLines.join("\n"), "utf8");

  return { jsonPath, mdPath, metrics };
}

async function main() {
  ensureDir(REPORTS_DIR);
  console.log("Collecting sanitized KakshaAI progress report evidence...");

  const tree = generateCleanFileTree();
  console.log(`1/4 Clean file tree saved: ${path.relative(REPO_ROOT, tree.outPath)} (${tree.lineCount} lines)`);

  const gitInfo = generateGitSummary();
  console.log(`2/4 Git summary saved:     ${path.relative(REPO_ROOT, gitInfo.outPath)} (HEAD ${gitInfo.head}, ${gitInfo.commitCount} commits)`);

  const testInfo = runServerTests();
  console.log(`3/4 Test results saved:    ${path.relative(REPO_ROOT, testInfo.outPath)} (${testInfo.passed ?? "?"}/${testInfo.total ?? "?"} passed)`);

  const omrInfo = runOmrSelftest();
  const measured = await collectMeasuredResults(gitInfo, testInfo, omrInfo);
  console.log(`4/4 Measured metrics saved:${path.relative(REPO_ROOT, measured.jsonPath)} & ${path.relative(REPO_ROOT, measured.mdPath)}`);
  console.log("Done. All outputs are sanitized (no .env, secrets, PII, or raw PDF text).");
}

main().catch((err) => {
  console.error("Evidence collection failed:", sanitizeText(err?.message || err));
  process.exit(1);
});
