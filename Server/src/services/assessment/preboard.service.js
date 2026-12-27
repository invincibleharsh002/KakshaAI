import {
  ALL_CHAPTER_NUMBERS,
  CBSE_GENERAL_INSTRUCTIONS,
  CBSE_MATH_STANDARD_BLUEPRINT,
  CBSE_SPREAD_RULES,
  STANDARD_AR_OPTIONS,
  UNIT_MARKS_TARGETS,
} from "../../config/cbseMathBlueprint.js";
import Assessment from "../../models/Assessment.model.js";
import Question from "../../models/Question.model.js";
import { BLOOM_LEVELS, CBSE_MATHS_UNITS } from "../../models/Topic.model.js";
import { validateQuestionQuality } from "../../validators/questionQuality.validator.js";

function getChapterNo(question) {
  return question?.chapterNo ?? question?.topicId?.chapterNo ?? null;
}

function getUnit(question) {
  return question?.unit || question?.topicId?.unit || "Unassigned";
}

function getChapterName(question) {
  return question?.topicId?.chapter || (getChapterNo(question) ? `Chapter ${getChapterNo(question)}` : "Unknown Chapter");
}

function hasInternalChoice(question) {
  if (question.type === "case") {
    const subParts = question.caseStudy?.subParts || [];
    const partIII = subParts.find((p) => p.label === "iii") || subParts[2];
    return Boolean(partIII?.alternative?.text);
  }
  return Boolean(question.alternative?.stem);
}

function isFullCbsePaper(blueprint) {
  const totalMarks = (blueprint.sections || []).reduce(
    (sum, s) => sum + Number(s.count || 0) * Number(s.marksEach || 0),
    0,
  );
  const totalQuestions = (blueprint.sections || []).reduce(
    (sum, s) => sum + Number(s.count || 0),
    0,
  );
  return totalMarks === 80 && totalQuestions === 38;
}

function buildSectionSlots(blueprint) {
  const slots = [];
  for (let sectionIdx = 0; sectionIdx < blueprint.sections.length; sectionIdx += 1) {
    const section = blueprint.sections[sectionIdx];
    const chapterFilter =
      Array.isArray(section.chapters) && section.chapters.length > 0
        ? new Set(section.chapters.map(Number))
        : null;

    const maxPerChapter = chapterFilter
      ? Math.max(Number(section.count || 1), section.maxPerChapter ?? CBSE_SPREAD_RULES.maxPerChapterInSection)
      : (section.maxPerChapter ??
          (section.type === "case" ? 1 : CBSE_SPREAD_RULES.maxPerChapterInSection));

    const typeCountsEntries =
      section.typeCounts && Object.keys(section.typeCounts).length > 0
        ? Object.entries(section.typeCounts).filter(([, c]) => Number(c) > 0)
        : null;

    if (typeCountsEntries) {
      for (const [slotType, count] of typeCountsEntries) {
        for (let i = 0; i < Number(count); i += 1) {
          slots.push({
            sectionIdx,
            sectionName: section.name,
            allowedTypes: [slotType],
            primaryType: slotType,
            marksEach: Number(section.marksEach),
            chapterFilter,
            maxPerChapter,
          });
        }
      }
    } else {
      const allowedTypes =
        Array.isArray(section.allowedTypes) && section.allowedTypes.length > 0
          ? section.allowedTypes
          : [section.type];
      for (let i = 0; i < Number(section.count); i += 1) {
        slots.push({
          sectionIdx,
          sectionName: section.name,
          allowedTypes,
          primaryType: section.type,
          marksEach: Number(section.marksEach),
          chapterFilter,
          maxPerChapter,
        });
      }
    }
  }
  return slots;
}

function formatQuestionForPaper(q, questionNumber) {
  const stem = q.stem || q.text || "";
  const answerKey = q.answerKey || q.answer || "";
  const options = Array.isArray(q.options)
    ? q.options.map((opt, idx) =>
        typeof opt === "string"
          ? { key: ["A", "B", "C", "D"][idx] || String(idx + 1), text: opt }
          : { key: opt.key, text: opt.text },
      )
    : [];

  return {
    questionNumber,
    _id: q._id,
    topicId: q.topicId?._id || q.topicId || null,
    chapterNo: getChapterNo(q),
    chapter: getChapterName(q),
    topic: q.topicId?.topic || "",
    unit: getUnit(q),
    type: q.type,
    stem,
    text: stem,
    options,
    answerKey,
    answer: answerKey,
    solutionSteps: Array.isArray(q.solutionSteps) ? q.solutionSteps : [],
    markingScheme: Array.isArray(q.markingScheme) ? q.markingScheme : [],
    figureSpec: q.figureSpec || null,
    assertion: q.assertion || null,
    reason: q.reason || null,
    caseStudy: q.caseStudy || null,
    alternative: q.alternative || null,
    hasInternalChoice: hasInternalChoice(q),
    explanation: q.explanation || "",
    marks: Number(q.marks),
    competencyBased: Boolean(q.competencyBased),
    bloomLevel: q.bloomLevel,
    competencyTag: q.competencyTag || "",
    difficulty: q.difficulty || "medium",
    source: q.source || "teacher",
  };
}

function scoreCandidate(candidate, state, slot, section, enforceSpread) {
  let score = 0;
  const ch = getChapterNo(candidate);
  const unit = getUnit(candidate);
  const sectionChapterMap = state.sectionChapterCounts[slot.sectionIdx];
  const sectionChCount = ch ? sectionChapterMap.get(ch) || 0 : 0;
  const paperChCount = ch ? state.paperChapterCounts.get(ch) || 0 : 0;

  // Prefer uncovered chapters across the whole paper (all-14-chapters rule)
  if (ch && paperChCount === 0) score += 45;
  else if (ch) score -= paperChCount * 4;

  // Prefer uncovered chapters within the current section (distinct-chapters rule)
  if (ch && sectionChCount === 0) score += 28;
  else score -= sectionChCount * 15;

  // Unit target balancing (+/- 2 marks)
  if (enforceSpread && UNIT_MARKS_TARGETS[unit] != null) {
    const target = UNIT_MARKS_TARGETS[unit];
    const current = state.unitMarks.get(unit) || 0;
    const after = current + Number(candidate.marks);
    const deficit = target - current;
    if (deficit > 0) {
      score += Math.min(24, deficit * 3);
    }
    if (after > target + CBSE_SPREAD_RULES.unitMarksTolerance) {
      score -= 35;
    }
  }

  // Competency-based balance (>= 50% of total marks)
  if (enforceSpread && state.competencyMarks < state.minCompetencyMarks && candidate.competencyBased) {
    score += 20;
  }

  // Internal choice fulfillment (Section B/C/D: 2 each; Section E: 3)
  const targetInternalChoices = Number(section.internalChoiceCount || 0);
  const currentInternalChoices = state.sectionInternalChoices[slot.sectionIdx];
  if (targetInternalChoices > 0 && currentInternalChoices < targetInternalChoices) {
    if (hasInternalChoice(candidate)) score += 26;
  }

  // Optional bloomMix preference
  const desiredBloom = Number(section.bloomMix?.[candidate.bloomLevel] || 0);
  const currentBloom = state.sectionBloomCounts[slot.sectionIdx].get(candidate.bloomLevel) || 0;
  if (desiredBloom > 0 && currentBloom < desiredBloom) {
    score += 18;
  }

  return score;
}

/**
 * Greedy selection with bounded backtracking for CBSE Class X Mathematics (Standard) preboard papers.
 * Enforces quality gate, zero question reuse, chapter spread, unit targets (+/-2), internal choices,
 * and competency-based minimum (50%), returning a detailed shortfall report when the bank cannot
 * satisfy all blueprint constraints.
 */
export function assemblePreboardFromPool(blueprintInput, approvedQuestions) {
  const blueprint = {
    title: blueprintInput.title || CBSE_MATH_STANDARD_BLUEPRINT.title,
    schoolName: blueprintInput.schoolName || CBSE_MATH_STANDARD_BLUEPRINT.schoolName,
    class: blueprintInput.class || CBSE_MATH_STANDARD_BLUEPRINT.class,
    subject: blueprintInput.subject || CBSE_MATH_STANDARD_BLUEPRINT.subject,
    subjectCode: blueprintInput.subjectCode || CBSE_MATH_STANDARD_BLUEPRINT.subjectCode,
    durationMinutes: blueprintInput.durationMinutes || CBSE_MATH_STANDARD_BLUEPRINT.durationMinutes,
    sections: blueprintInput.sections || CBSE_MATH_STANDARD_BLUEPRINT.sections,
    enforceSpreadRules: blueprintInput.enforceSpreadRules,
  };

  const hasExplicitChapterFilter = (blueprint.sections || []).some(
    (s) => Array.isArray(s.chapters) && s.chapters.length > 0,
  );
  const enforceSpread =
    blueprint.enforceSpreadRules !== undefined
      ? Boolean(blueprint.enforceSpreadRules)
      : isFullCbsePaper(blueprint) && !hasExplicitChapterFilter;

  // Filter strictly to approved questions that pass the quality gate.
  const validPool = (approvedQuestions || []).filter(
    (q) => q && q.status === "approved" && validateQuestionQuality(q).valid,
  );

  const slots = buildSectionSlots(blueprint);
  const targetMarks = blueprint.sections.reduce(
    (sum, s) => sum + Number(s.count) * Number(s.marksEach),
    0,
  );
  const minCompetencyMarks = Math.ceil(
    (targetMarks * CBSE_SPREAD_RULES.minCompetencyMarksPercent) / 100,
  );

  const makeEmptyState = () => ({
    usedIds: new Set(),
    paperChapterCounts: new Map(),
    unitMarks: new Map(),
    competencyMarks: 0,
    sectionPicks: blueprint.sections.map(() => []),
    sectionChapterCounts: blueprint.sections.map(() => new Map()),
    sectionInternalChoices: blueprint.sections.map(() => 0),
    sectionBloomCounts: blueprint.sections.map(() => new Map()),
  });

  const isEligibleForSlot = (q, slot, state) => {
    const id = String(q._id);
    if (state.usedIds.has(id)) return false;
    if (!slot.allowedTypes.includes(q.type)) return false;
    if (Number(q.marks) !== slot.marksEach) return false;
    const ch = getChapterNo(q);
    if (slot.chapterFilter && (!ch || !slot.chapterFilter.has(Number(ch)))) {
      return false;
    }
    if (ch) {
      const currentInSection = state.sectionChapterCounts[slot.sectionIdx].get(ch) || 0;
      if (currentInSection >= slot.maxPerChapter) return false;
    }
    return true;
  };

  const applyPick = (q, slot, state) => {
    const id = String(q._id);
    const ch = getChapterNo(q);
    const unit = getUnit(q);
    state.usedIds.add(id);
    state.sectionPicks[slot.sectionIdx].push(q);
    if (ch) {
      state.paperChapterCounts.set(ch, (state.paperChapterCounts.get(ch) || 0) + 1);
      const secMap = state.sectionChapterCounts[slot.sectionIdx];
      secMap.set(ch, (secMap.get(ch) || 0) + 1);
    }
    state.unitMarks.set(unit, (state.unitMarks.get(unit) || 0) + Number(q.marks));
    if (q.competencyBased) state.competencyMarks += Number(q.marks);
    if (hasInternalChoice(q)) state.sectionInternalChoices[slot.sectionIdx] += 1;
    const bloomMap = state.sectionBloomCounts[slot.sectionIdx];
    bloomMap.set(q.bloomLevel, (bloomMap.get(q.bloomLevel) || 0) + 1);
  };

  const undoPick = (q, slot, state) => {
    const id = String(q._id);
    const ch = getChapterNo(q);
    const unit = getUnit(q);
    state.usedIds.delete(id);
    state.sectionPicks[slot.sectionIdx].pop();
    if (ch) {
      state.paperChapterCounts.set(ch, Math.max(0, (state.paperChapterCounts.get(ch) || 1) - 1));
      const secMap = state.sectionChapterCounts[slot.sectionIdx];
      const next = (secMap.get(ch) || 1) - 1;
      if (next <= 0) secMap.delete(ch);
      else secMap.set(ch, next);
    }
    state.unitMarks.set(unit, Math.max(0, (state.unitMarks.get(unit) || 0) - Number(q.marks)));
    if (q.competencyBased) state.competencyMarks -= Number(q.marks);
    if (hasInternalChoice(q)) state.sectionInternalChoices[slot.sectionIdx] -= 1;
    const bloomMap = state.sectionBloomCounts[slot.sectionIdx];
    bloomMap.set(q.bloomLevel, Math.max(0, (bloomMap.get(q.bloomLevel) || 1) - 1));
  };

  const evaluatePaperConstraints = (state) => {
    if (!enforceSpread) return true;
    for (let sIdx = 0; sIdx < blueprint.sections.length; sIdx += 1) {
      const sec = blueprint.sections[sIdx];
      const minDistinct = sec.minDistinctChapters ?? 0;
      if (minDistinct > 0 && state.sectionChapterCounts[sIdx].size < minDistinct) {
        return false;
      }
      const reqChoices = Number(sec.internalChoiceCount || 0);
      if (reqChoices > 0 && state.sectionInternalChoices[sIdx] < reqChoices) {
        return false;
      }
    }
    for (const ch of ALL_CHAPTER_NUMBERS) {
      if ((state.paperChapterCounts.get(ch) || 0) < 1) return false;
    }
    for (const [unit, target] of Object.entries(UNIT_MARKS_TARGETS)) {
      const actual = state.unitMarks.get(unit) || 0;
      if (Math.abs(actual - target) > CBSE_SPREAD_RULES.unitMarksTolerance) {
        return false;
      }
    }
    if (state.competencyMarks < minCompetencyMarks) return false;
    return true;
  };

  // Bounded greedy + backtracking search
  const state = makeEmptyState();
  let bestSnapshot = null;
  let bestFilled = -1;
  let backtrackSteps = 0;
  const MAX_BACKTRACK_STEPS = 450;

  const snapshotState = () => state.sectionPicks.map((list) => [...list]);

  const solve = (slotIndex) => {
    backtrackSteps += 1;
    if (slotIndex >= slots.length) {
      const filled = state.usedIds.size;
      if (filled > bestFilled) {
        bestFilled = filled;
        bestSnapshot = snapshotState();
      }
      return evaluatePaperConstraints(state);
    }

    const slot = slots[slotIndex];
    const section = blueprint.sections[slot.sectionIdx];
    const eligible = validPool
      .filter((q) => isEligibleForSlot(q, slot, state))
      .sort(
        (a, b) =>
          scoreCandidate(b, state, slot, section, enforceSpread) -
          scoreCandidate(a, state, slot, section, enforceSpread),
      );

    if (eligible.length === 0) {
      // Cannot fill this slot; skip it to keep assembling best-effort partial paper.
      return solve(slotIndex + 1);
    }

    const branchLimit = backtrackSteps < MAX_BACKTRACK_STEPS ? Math.min(eligible.length, 3) : 1;
    for (let i = 0; i < branchLimit; i += 1) {
      const candidate = eligible[i];
      applyPick(candidate, slot, state);
      const solved = solve(slotIndex + 1);
      if (solved) return true;
      undoPick(candidate, slot, state);
      if (backtrackSteps >= MAX_BACKTRACK_STEPS) break;
    }

    return false;
  };

  const fullySatisfied = solve(0);
  const chosenSections = fullySatisfied
    ? state.sectionPicks
    : bestSnapshot || state.sectionPicks;

  // Build formatted sections & collect comprehensive shortfalls
  const shortfalls = [];
  const sectionsResult = [];
  const selectedQuestions = [];
  let runningQuestionNo = 1;

  for (let sIdx = 0; sIdx < blueprint.sections.length; sIdx += 1) {
    const section = blueprint.sections[sIdx];
    const picked = chosenSections[sIdx] || [];
    const allowedTypes =
      Array.isArray(section.allowedTypes) && section.allowedTypes.length > 0
        ? section.allowedTypes
        : [section.type];

    // Order Section A so MCQs come first (Q1..Q18) and Assertion-Reason last (Q19..Q20)
    if (section.typeCounts?.mcq && section.typeCounts?.assertion_reason) {
      picked.sort((a, b) => {
        if (a.type === b.type) return 0;
        return a.type === "mcq" ? -1 : 1;
      });
    }

    // Check type-specific shortfalls (e.g. 18 MCQ + 2 Assertion-Reason in Section A)
    if (section.typeCounts && Object.keys(section.typeCounts).length > 0) {
      for (const [reqType, reqCount] of Object.entries(section.typeCounts)) {
        const fulfilled = picked.filter((q) => q.type === reqType).length;
        if (fulfilled < Number(reqCount)) {
          const missing = Number(reqCount) - fulfilled;
          shortfalls.push({
            scope: "section_type",
            section: section.name,
            chapter: null,
            type: reqType,
            requested: Number(reqCount),
            fulfilled,
            missing,
            message: `${section.name} is missing ${missing} approved ${reqType} question(s) of ${section.marksEach} mark(s).`,
          });
        }
      }
    } else if (picked.length < Number(section.count)) {
      const missing = Number(section.count) - picked.length;
      shortfalls.push({
        scope: "section",
        section: section.name,
        chapter: Array.isArray(section.chapters) && section.chapters.length ? section.chapters.join(",") : null,
        type: section.type,
        requested: Number(section.count),
        fulfilled: picked.length,
        missing,
        message: `${section.name} is missing ${missing} approved ${allowedTypes.join("/")} question(s) of ${section.marksEach} mark(s).`,
      });
    }

    // Check internal choice shortfall
    const reqChoices = Number(section.internalChoiceCount || 0);
    if (enforceSpread && reqChoices > 0) {
      const actualChoices = picked.filter(hasInternalChoice).length;
      if (actualChoices < reqChoices) {
        const missing = reqChoices - actualChoices;
        shortfalls.push({
          scope: "internal_choice",
          section: section.name,
          chapter: null,
          type: section.type,
          requested: reqChoices,
          fulfilled: actualChoices,
          missing,
          message: `${section.name} needs ${missing} more question(s) with internal choice (OR alternative).`,
        });
      }
    }

    // Check section distinct-chapter spread shortfall
    const minDistinct = Number(section.minDistinctChapters || 0);
    if (enforceSpread && minDistinct > 0) {
      const distinctChapters = new Set(picked.map(getChapterNo).filter(Boolean)).size;
      if (distinctChapters < minDistinct) {
        shortfalls.push({
          scope: "chapter_spread",
          section: section.name,
          chapter: null,
          type: section.type,
          requested: minDistinct,
          fulfilled: distinctChapters,
          missing: minDistinct - distinctChapters,
          message: `${section.name} covers ${distinctChapters} distinct chapter(s); requires at least ${minDistinct}.`,
        });
      }
    }

    const formattedQuestions = picked.map((q) => {
      const item = formatQuestionForPaper(q, runningQuestionNo);
      runningQuestionNo += 1;
      selectedQuestions.push(q);
      return item;
    });

    const marksFormula =
      section.marksFormula ||
      `${section.count} × ${section.marksEach} = ${Number(section.count) * Number(section.marksEach)}`;

    sectionsResult.push({
      name: section.name,
      label: section.label || "",
      marksFormula,
      type: section.type,
      allowedTypes,
      requestedCount: Number(section.count),
      fulfilledCount: formattedQuestions.length,
      marksEach: Number(section.marksEach),
      internalChoiceCount: reqChoices,
      sectionTargetMarks: Number(section.count) * Number(section.marksEach),
      sectionAchievedMarks: formattedQuestions.reduce((sum, q) => sum + q.marks, 0),
      questions: formattedQuestions,
    });
  }

  // Coverage report calculations
  const achievedMarks = selectedQuestions.reduce((sum, q) => sum + Number(q.marks), 0);
  const requestedQuestions = blueprint.sections.reduce((sum, s) => sum + Number(s.count), 0);
  const competencyMarks = selectedQuestions
    .filter((q) => q.competencyBased)
    .reduce((sum, q) => sum + Number(q.marks), 0);
  const competencyPercent =
    achievedMarks > 0 ? Math.round((competencyMarks / achievedMarks) * 100) : 0;

  const unitTotals = new Map(
    CBSE_MATHS_UNITS.map((unit) => [
      unit,
      {
        unit,
        marks: 0,
        targetMarks: UNIT_MARKS_TARGETS[unit] ?? null,
        questionCount: 0,
      },
    ]),
  );
  const chapterTotals = new Map();
  const coveredChapterSet = new Set();
  const bloomTotals = new Map(
    BLOOM_LEVELS.map((level) => [level, { bloomLevel: level, count: 0, marks: 0 }]),
  );

  for (const q of selectedQuestions) {
    const unit = getUnit(q);
    if (!unitTotals.has(unit)) {
      unitTotals.set(unit, { unit, marks: 0, targetMarks: null, questionCount: 0 });
    }
    const uEntry = unitTotals.get(unit);
    uEntry.marks += Number(q.marks);
    uEntry.questionCount += 1;

    const chNo = getChapterNo(q);
    if (chNo) coveredChapterSet.add(Number(chNo));
    const chKey = `${chNo || 0}-${getChapterName(q)}`;
    if (!chapterTotals.has(chKey)) {
      chapterTotals.set(chKey, {
        chapterNo: chNo || 0,
        chapter: getChapterName(q),
        unit,
        marks: 0,
        questionCount: 0,
      });
    }
    const chEntry = chapterTotals.get(chKey);
    chEntry.marks += Number(q.marks);
    chEntry.questionCount += 1;

    if (bloomTotals.has(q.bloomLevel)) {
      const bEntry = bloomTotals.get(q.bloomLevel);
      bEntry.count += 1;
      bEntry.marks += Number(q.marks);
    }
  }

  // Paper-wide spread shortfalls (when enforcing CBSE rules)
  if (enforceSpread) {
    for (const ch of ALL_CHAPTER_NUMBERS) {
      if (!coveredChapterSet.has(ch)) {
        shortfalls.push({
          scope: "chapter_coverage",
          section: "All Sections",
          chapter: ch,
          type: "any",
          requested: 1,
          fulfilled: 0,
          missing: 1,
          message: `Chapter ${ch} is not represented in the paper (all 14 chapters must appear at least once).`,
        });
      }
    }

    for (const [unit, target] of Object.entries(UNIT_MARKS_TARGETS)) {
      const actual = unitTotals.get(unit)?.marks || 0;
      const diff = actual - target;
      if (Math.abs(diff) > CBSE_SPREAD_RULES.unitMarksTolerance) {
        shortfalls.push({
          scope: "unit_marks",
          section: "All Sections",
          chapter: null,
          type: unit,
          requested: target,
          fulfilled: actual,
          missing: Math.max(0, target - actual),
          message: `Unit "${unit}" has ${actual} marks (target ${target} ± ${CBSE_SPREAD_RULES.unitMarksTolerance}).`,
        });
      }
    }

    if (competencyMarks < minCompetencyMarks) {
      shortfalls.push({
        scope: "competency",
        section: "All Sections",
        chapter: null,
        type: "competency_based",
        requested: minCompetencyMarks,
        fulfilled: competencyMarks,
        missing: minCompetencyMarks - competencyMarks,
        message: `Competency-based marks are ${competencyMarks}/${achievedMarks} (${competencyPercent}%); CBSE requires at least ${CBSE_SPREAD_RULES.minCompetencyMarksPercent}% (${minCompetencyMarks} marks).`,
      });
    }
  }

  const marksPerUnit = [...unitTotals.values()].map((entry) => ({
    ...entry,
    sharePercent: achievedMarks > 0 ? Math.round((entry.marks / achievedMarks) * 100) : 0,
  }));

  const marksPerChapter = [...chapterTotals.values()].sort(
    (a, b) => a.chapterNo - b.chapterNo,
  );

  const bloomDistribution = [...bloomTotals.values()].map((entry) => ({
    ...entry,
    sharePercent:
      selectedQuestions.length > 0
        ? Math.round((entry.count / selectedQuestions.length) * 100)
        : 0,
  }));

  return {
    paper: {
      title: blueprint.title,
      schoolName: blueprint.schoolName,
      class: blueprint.class,
      subject: blueprint.subject,
      subjectCode: blueprint.subjectCode,
      durationMinutes: blueprint.durationMinutes,
      generalInstructions: CBSE_GENERAL_INSTRUCTIONS,
      standardAssertionReasonOptions: STANDARD_AR_OPTIONS,
      targetMarks,
      totalMarks: achievedMarks,
      totalQuestions: selectedQuestions.length,
      sections: sectionsResult,
    },
    questionIds: selectedQuestions.map((q) => q._id),
    coverageReport: {
      isComplete: shortfalls.length === 0,
      targetMarks,
      achievedMarks,
      missingMarks: Math.max(0, targetMarks - achievedMarks),
      requestedQuestions,
      selectedQuestions: selectedQuestions.length,
      competencyMarks,
      competencyPercent,
      minCompetencyMarksPercent: CBSE_SPREAD_RULES.minCompetencyMarksPercent,
      marksPerUnit,
      marksPerChapter,
      bloomDistribution,
      shortfalls,
    },
  };
}

export async function createPreboardAssessment(blueprint) {
  const approvedQuestions = await Question.find({ status: "approved" })
    .populate("topicId", "topicKey chapterNo chapter topic unit bloomsFocus")
    .lean();

  const assembled = assemblePreboardFromPool(blueprint, approvedQuestions);

  let assessment = null;
  if (assembled.questionIds.length > 0) {
    assessment = await Assessment.create({
      title: blueprint.title || CBSE_MATH_STANDARD_BLUEPRINT.title,
      class: blueprint.class || CBSE_MATH_STANDARD_BLUEPRINT.class,
      subject: blueprint.subject || CBSE_MATH_STANDARD_BLUEPRINT.subject,
      blueprint: {
        sections: blueprint.sections,
      },
      questionIds: assembled.questionIds,
      totalMarks: assembled.paper.totalMarks,
    });
  }

  return {
    assessment,
    paper: assembled.paper,
    coverageReport: assembled.coverageReport,
  };
}

/**
 * Loads a saved Assessment by ID and reconstructs the ordered CBSE paper structure
 * for the /paper/:id view (Question Paper + Answer Key & Marking Scheme).
 */
export async function getPreboardAssessmentById(id) {
  const assessment = await Assessment.findById(id)
    .populate({
      path: "questionIds",
      populate: {
        path: "topicId",
        select: "topicKey chapterNo chapter topic unit bloomsFocus",
      },
    })
    .lean();

  if (!assessment) return null;

  const questions = (assessment.questionIds || []).filter(Boolean);
  const blueprintSections = assessment.blueprint?.sections || CBSE_MATH_STANDARD_BLUEPRINT.sections;

  const sectionsResult = [];
  let cursor = 0;
  let runningQuestionNo = 1;

  for (const bpSection of blueprintSections) {
    const allowedTypes =
      Array.isArray(bpSection.allowedTypes) && bpSection.allowedTypes.length > 0
        ? bpSection.allowedTypes
        : [bpSection.type];

    const sectionQuestions = [];
    while (
      cursor < questions.length &&
      sectionQuestions.length < Number(bpSection.count) &&
      allowedTypes.includes(questions[cursor].type) &&
      Number(questions[cursor].marks) === Number(bpSection.marksEach)
    ) {
      sectionQuestions.push(formatQuestionForPaper(questions[cursor], runningQuestionNo));
      runningQuestionNo += 1;
      cursor += 1;
    }

    const defaultMeta = CBSE_MATH_STANDARD_BLUEPRINT.sections.find(
      (s) => s.name === bpSection.name,
    );

    sectionsResult.push({
      name: bpSection.name,
      label: bpSection.label || defaultMeta?.label || "",
      marksFormula:
        defaultMeta?.marksFormula ||
        `${bpSection.count} × ${bpSection.marksEach} = ${Number(bpSection.count) * Number(bpSection.marksEach)}`,
      type: bpSection.type,
      allowedTypes,
      requestedCount: Number(bpSection.count),
      fulfilledCount: sectionQuestions.length,
      marksEach: Number(bpSection.marksEach),
      sectionTargetMarks: Number(bpSection.count) * Number(bpSection.marksEach),
      sectionAchievedMarks: sectionQuestions.reduce((sum, q) => sum + q.marks, 0),
      questions: sectionQuestions,
    });
  }

  const targetMarks = blueprintSections.reduce(
    (sum, s) => sum + Number(s.count) * Number(s.marksEach),
    0,
  );

  return {
    assessment: {
      _id: assessment._id,
      title: assessment.title,
      class: assessment.class,
      subject: assessment.subject,
      totalMarks: assessment.totalMarks,
      createdAt: assessment.createdAt,
    },
    paper: {
      title: assessment.title,
      schoolName: CBSE_MATH_STANDARD_BLUEPRINT.schoolName,
      class: assessment.class || CBSE_MATH_STANDARD_BLUEPRINT.class,
      subject: assessment.subject || CBSE_MATH_STANDARD_BLUEPRINT.subject,
      subjectCode: CBSE_MATH_STANDARD_BLUEPRINT.subjectCode,
      durationMinutes: CBSE_MATH_STANDARD_BLUEPRINT.durationMinutes,
      generalInstructions: CBSE_GENERAL_INSTRUCTIONS,
      standardAssertionReasonOptions: STANDARD_AR_OPTIONS,
      targetMarks,
      totalMarks: assessment.totalMarks,
      totalQuestions: runningQuestionNo - 1,
      sections: sectionsResult,
    },
  };
}
