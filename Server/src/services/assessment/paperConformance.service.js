import {
  ALL_CHAPTER_NUMBERS,
  CBSE_MATH_STANDARD_BLUEPRINT,
  CBSE_SPREAD_RULES,
  UNIT_MARKS_TARGETS,
} from "../../config/cbseMathBlueprint.js";
import { figureSpecSchema } from "../../validators/figureSpec.validator.js";
import {
  BANNED_PLACEHOLDER_PHRASES,
  validateQuestionQuality,
} from "../../validators/questionQuality.validator.js";

function normalizeStem(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function hasInternalChoice(q) {
  if (q.type === "case") {
    const subParts = q.caseStudy?.subParts || [];
    const partIII = subParts.find((p) => p.label === "iii") || subParts[2];
    return Boolean(partIII?.alternative?.text);
  }
  return Boolean(q.alternative?.stem);
}

/**
 * Evaluates a reconstructed preboard paper against CBSE_MATH_STANDARD_BLUEPRINT.
 * Returns { passed: boolean, checks: Array<{ name, passed, details }>, summary }.
 */
export function evaluatePaperConformance(paper) {
  const checks = [];
  const allQuestions = [];
  const sectionsByName = new Map();

  for (const sec of paper?.sections || []) {
    sectionsByName.set(sec.name, sec);
    for (const q of sec.questions || []) {
      allQuestions.push({ ...q, sectionName: sec.name });
    }
  }

  // 1. Section counts & marks
  const sectionIssues = [];
  for (const bpSec of CBSE_MATH_STANDARD_BLUEPRINT.sections) {
    const actual = sectionsByName.get(bpSec.name);
    const qs = actual?.questions || [];
    const marks = qs.reduce((s, q) => s + Number(q.marks || 0), 0);
    const expectedMarks = bpSec.count * bpSec.marksEach;
    if (qs.length !== bpSec.count || marks !== expectedMarks) {
      sectionIssues.push(
        `${bpSec.name}: got ${qs.length} Qs / ${marks}m (expected ${bpSec.count} Qs / ${expectedMarks}m)`,
      );
    }
    if (bpSec.typeCounts) {
      for (const [t, expectedCount] of Object.entries(bpSec.typeCounts)) {
        const gotCount = qs.filter((q) => q.type === t).length;
        if (gotCount !== expectedCount) {
          sectionIssues.push(`${bpSec.name} (${t}): got ${gotCount} (expected ${expectedCount})`);
        }
      }
    }
  }
  const totalMarks = allQuestions.reduce((s, q) => s + Number(q.marks || 0), 0);
  if (allQuestions.length !== CBSE_MATH_STANDARD_BLUEPRINT.totalQuestions) {
    sectionIssues.push(
      `Total questions: ${allQuestions.length} (expected ${CBSE_MATH_STANDARD_BLUEPRINT.totalQuestions})`,
    );
  }
  if (totalMarks !== CBSE_MATH_STANDARD_BLUEPRINT.totalMarks) {
    sectionIssues.push(
      `Total marks: ${totalMarks} (expected ${CBSE_MATH_STANDARD_BLUEPRINT.totalMarks})`,
    );
  }
  checks.push({
    name: "Section counts and marks",
    passed: sectionIssues.length === 0,
    details:
      sectionIssues.length === 0
        ? "All 5 sections match 38 questions / 80 marks (A:20x1, B:5x2, C:6x3, D:4x5, E:3x4)."
        : sectionIssues.join("; "),
  });

  // 2. Internal choices
  const choiceIssues = [];
  for (const bpSec of CBSE_MATH_STANDARD_BLUEPRINT.sections) {
    if (!bpSec.internalChoiceCount) continue;
    const qs = sectionsByName.get(bpSec.name)?.questions || [];
    const actualChoices = qs.filter(hasInternalChoice).length;
    if (actualChoices < bpSec.internalChoiceCount) {
      choiceIssues.push(
        `${bpSec.name}: ${actualChoices}/${bpSec.internalChoiceCount} internal choices`,
      );
    }
  }
  checks.push({
    name: "Internal choices",
    passed: choiceIssues.length === 0,
    details:
      choiceIssues.length === 0
        ? "Internal choice counts met (B:2, C:2, D:2, E sub-part iii:3)."
        : choiceIssues.join("; "),
  });

  // 3. Chapter coverage, spread & unit targets
  const chapterIssues = [];
  const coveredChapters = new Set(allQuestions.map((q) => Number(q.chapterNo)).filter(Boolean));
  const missingChapters = ALL_CHAPTER_NUMBERS.filter((ch) => !coveredChapters.has(ch));
  if (missingChapters.length > 0) {
    chapterIssues.push(`Missing chapter(s): ${missingChapters.join(", ")}`);
  }

  for (const bpSec of CBSE_MATH_STANDARD_BLUEPRINT.sections) {
    const qs = sectionsByName.get(bpSec.name)?.questions || [];
    const counts = new Map();
    for (const q of qs) {
      const ch = Number(q.chapterNo);
      if (ch) counts.set(ch, (counts.get(ch) || 0) + 1);
    }
    const maxAllowed = bpSec.maxPerChapter ?? CBSE_SPREAD_RULES.maxPerChapterInSection;
    for (const [ch, cnt] of counts.entries()) {
      if (cnt > maxAllowed) {
        chapterIssues.push(`${bpSec.name}: Ch.${ch} appears ${cnt} times (max ${maxAllowed})`);
      }
    }
    if (bpSec.minDistinctChapters && counts.size < bpSec.minDistinctChapters) {
      chapterIssues.push(
        `${bpSec.name}: covers ${counts.size} distinct chapter(s) (min ${bpSec.minDistinctChapters})`,
      );
    }
  }

  const unitMarks = new Map();
  for (const q of allQuestions) {
    if (q.unit) unitMarks.set(q.unit, (unitMarks.get(q.unit) || 0) + Number(q.marks || 0));
  }
  for (const [unit, target] of Object.entries(UNIT_MARKS_TARGETS)) {
    const actual = unitMarks.get(unit) || 0;
    if (Math.abs(actual - target) > CBSE_SPREAD_RULES.unitMarksTolerance) {
      chapterIssues.push(
        `Unit ${unit}: ${actual}m outside target ${target} ± ${CBSE_SPREAD_RULES.unitMarksTolerance}`,
      );
    }
  }
  checks.push({
    name: "Chapter coverage and unit targets",
    passed: chapterIssues.length === 0,
    details:
      chapterIssues.length === 0
        ? `All 14 chapters covered; section spreads and unit marks within ±${CBSE_SPREAD_RULES.unitMarksTolerance}.`
        : chapterIssues.join("; "),
  });

  // 4. Figure presence and validity
  const figureIssues = [];
  let validFigureCount = 0;
  for (const q of allQuestions) {
    const specs = [q.figureSpec, q.alternative?.figureSpec, q.caseStudy?.figureSpec].filter(Boolean);
    for (const spec of specs) {
      const parsed = figureSpecSchema.safeParse(spec);
      if (!parsed.success) {
        figureIssues.push(`Q${q.questionNumber}: invalid figureSpec (${spec.type || "unknown"})`);
      } else {
        validFigureCount += 1;
      }
    }
  }
  if (validFigureCount === 0) {
    figureIssues.push("Paper contains 0 valid figures (expected figure-based board questions).");
  }
  checks.push({
    name: "Figure presence and schema validity",
    passed: figureIssues.length === 0,
    details:
      figureIssues.length === 0
        ? `${validFigureCount} valid deterministic figure(s) verified against shared schema.`
        : figureIssues.join("; "),
  });

  // 5. Competency share
  const competencyMarks = allQuestions
    .filter((q) => q.competencyBased)
    .reduce((s, q) => s + Number(q.marks || 0), 0);
  const competencyPercent = totalMarks > 0 ? Math.round((competencyMarks / totalMarks) * 100) : 0;
  const competencyPassed =
    competencyPercent >= CBSE_SPREAD_RULES.minCompetencyMarksPercent;
  checks.push({
    name: "Competency-based share",
    passed: competencyPassed,
    details: `${competencyMarks}/${totalMarks} marks (${competencyPercent}%; minimum ${CBSE_SPREAD_RULES.minCompetencyMarksPercent}%).`,
  });

  // 6. Placeholder text & quality gate
  const placeholderIssues = [];
  for (const q of allQuestions) {
    const quality = validateQuestionQuality(q);
    if (!quality.valid) {
      placeholderIssues.push(`Q${q.questionNumber}: ${quality.errors.join(", ")}`);
    } else {
      const raw = JSON.stringify({ stem: q.stem, caseStudy: q.caseStudy }).toLowerCase();
      for (const phrase of BANNED_PLACEHOLDER_PHRASES) {
        if (raw.includes(phrase.toLowerCase())) {
          placeholderIssues.push(`Q${q.questionNumber}: contains "${phrase}"`);
        }
      }
    }
  }
  checks.push({
    name: "Placeholder text and quality gate",
    passed: placeholderIssues.length === 0,
    details:
      placeholderIssues.length === 0
        ? "Zero banned placeholder phrases; all questions pass quality gate."
        : placeholderIssues.join("; "),
  });

  // 7. Duplicates
  const seenIds = new Set();
  const seenStems = new Set();
  const duplicateIssues = [];
  for (const q of allQuestions) {
    const id = String(q._id || "");
    if (id && seenIds.has(id)) {
      duplicateIssues.push(`Duplicate questionId ${id} at Q${q.questionNumber}`);
    }
    if (id) seenIds.add(id);

    const norm = normalizeStem(q.caseStudy?.passage || q.stem || q.text);
    if (norm && seenStems.has(norm)) {
      duplicateIssues.push(`Duplicate stem text at Q${q.questionNumber}`);
    }
    if (norm) seenStems.add(norm);
  }
  checks.push({
    name: "Duplicate detection",
    passed: duplicateIssues.length === 0,
    details:
      duplicateIssues.length === 0
        ? "No duplicate question IDs or duplicate stems."
        : duplicateIssues.join("; "),
  });

  const passedCount = checks.filter((c) => c.passed).length;
  return {
    passed: passedCount === checks.length,
    passedCount,
    totalChecks: checks.length,
    checks,
  };
}
