import Assessment from "../../models/Assessment.model.js";
import Question from "../../models/Question.model.js";
import { BLOOM_LEVELS, CBSE_MATHS_UNITS } from "../../models/Topic.model.js";

function getChapterNo(question) {
  return question?.topicId?.chapterNo ?? question?.topicId?.chapterNumber ?? null;
}

function getUnit(question) {
  return question?.topicId?.unit || "Unassigned";
}

function getChapterName(question) {
  return question?.topicId?.chapter || "Unknown Chapter";
}

/**
 * Deterministically assembles a non-repeating preboard paper from approved questions
 * and produces a detailed coverage report (marks per unit, Bloom distribution, shortfalls).
 */
export function assemblePreboardFromPool(blueprint, approvedQuestions) {
  const usedIds = new Set();
  const sectionsResult = [];
  const selectedQuestions = [];
  const shortfalls = [];
  let runningQuestionNo = 1;

  for (const section of blueprint.sections) {
    const allowedTypes =
      Array.isArray(section.allowedTypes) && section.allowedTypes.length > 0
        ? section.allowedTypes
        : [section.type];
    const chapterFilter =
      Array.isArray(section.chapters) && section.chapters.length > 0
        ? new Set(section.chapters.map(Number))
        : null;

    const isEligible = (q) => {
      const id = String(q._id);
      if (usedIds.has(id)) return false;
      if (q.status !== "approved") return false;
      if (!allowedTypes.includes(q.type)) return false;
      if (Number(q.marks) !== Number(section.marksEach)) return false;
      if (chapterFilter) {
        const ch = getChapterNo(q);
        if (!ch || !chapterFilter.has(Number(ch))) return false;
      }
      return true;
    };

    const sectionPicked = [];

    // 1. Honor optional bloomMix counts first
    const bloomMixEntries = Object.entries(section.bloomMix || {}).filter(
      ([, desired]) => Number(desired) > 0,
    );

    for (const [bloomLevel, desiredCountRaw] of bloomMixEntries) {
      const desiredCount = Math.min(
        Number(desiredCountRaw),
        section.count - sectionPicked.length,
      );
      if (desiredCount <= 0) continue;

      const bloomCandidates = approvedQuestions.filter(
        (q) => isEligible(q) && q.bloomLevel === bloomLevel,
      );

      let pickedForBloom = 0;
      for (const candidate of bloomCandidates) {
        if (pickedForBloom >= desiredCount) break;
        usedIds.add(String(candidate._id));
        sectionPicked.push(candidate);
        pickedForBloom += 1;
      }

      if (pickedForBloom < desiredCount) {
        shortfalls.push({
          scope: "bloomMix",
          section: section.name,
          type: section.type,
          allowedTypes,
          marksEach: section.marksEach,
          bloomLevel,
          chapters: chapterFilter ? [...chapterFilter] : [],
          requested: desiredCount,
          fulfilled: pickedForBloom,
          missing: desiredCount - pickedForBloom,
          message: `${section.name} needs ${desiredCount - pickedForBloom} more approved ${allowedTypes.join("/")} question(s) of ${section.marksEach} mark(s) at Bloom level "${bloomLevel}".`,
        });
      }
    }

    // 2. Fill remaining section slots without repeats, favoring chapter/unit diversity
    const remainingNeeded = section.count - sectionPicked.length;
    if (remainingNeeded > 0) {
      const remainingCandidates = approvedQuestions.filter(isEligible);
      const chapterCounts = new Map();
      for (const q of selectedQuestions) {
        const ch = getChapterNo(q);
        if (ch) chapterCounts.set(ch, (chapterCounts.get(ch) || 0) + 1);
      }

      remainingCandidates.sort((a, b) => {
        const aCount = chapterCounts.get(getChapterNo(a)) || 0;
        const bCount = chapterCounts.get(getChapterNo(b)) || 0;
        if (aCount !== bCount) return aCount - bCount;
        return (getChapterNo(a) || 99) - (getChapterNo(b) || 99);
      });

      for (const candidate of remainingCandidates) {
        if (sectionPicked.length >= section.count) break;
        usedIds.add(String(candidate._id));
        sectionPicked.push(candidate);
        const ch = getChapterNo(candidate);
        if (ch) chapterCounts.set(ch, (chapterCounts.get(ch) || 0) + 1);
      }
    }

    if (sectionPicked.length < section.count) {
      const missing = section.count - sectionPicked.length;
      const chapterNote = chapterFilter
        ? ` in chapter(s) ${[...chapterFilter].join(", ")}`
        : "";
      shortfalls.push({
        scope: "section",
        section: section.name,
        type: section.type,
        allowedTypes,
        marksEach: section.marksEach,
        chapters: chapterFilter ? [...chapterFilter] : [],
        requested: section.count,
        fulfilled: sectionPicked.length,
        missing,
        message: `${section.name} is short by ${missing} approved ${allowedTypes.join("/")} question(s) of ${section.marksEach} mark(s)${chapterNote}.`,
      });
    }

    const formattedQuestions = sectionPicked.map((q) => {
      const item = {
        questionNumber: runningQuestionNo,
        _id: q._id,
        topicId: q.topicId?._id || q.topicId,
        chapterNo: getChapterNo(q),
        chapter: getChapterName(q),
        topic: q.topicId?.topic || "",
        unit: getUnit(q),
        type: q.type,
        text: q.text,
        caseStudy: q.caseStudy,
        options: q.options || [],
        answer: q.answer,
        explanation: q.explanation || "",
        marks: q.marks,
        bloomLevel: q.bloomLevel,
        competencyTag: q.competencyTag,
        difficulty: q.difficulty,
        source: q.source,
      };
      runningQuestionNo += 1;
      selectedQuestions.push(q);
      return item;
    });

    sectionsResult.push({
      name: section.name,
      type: section.type,
      allowedTypes,
      requestedCount: section.count,
      fulfilledCount: formattedQuestions.length,
      marksEach: section.marksEach,
      sectionTargetMarks: section.count * section.marksEach,
      sectionAchievedMarks: formattedQuestions.reduce((sum, q) => sum + q.marks, 0),
      questions: formattedQuestions,
    });
  }

  // Coverage report calculations
  const targetMarks = blueprint.sections.reduce(
    (sum, s) => sum + s.count * s.marksEach,
    0,
  );
  const achievedMarks = selectedQuestions.reduce((sum, q) => sum + q.marks, 0);
  const requestedQuestions = blueprint.sections.reduce((sum, s) => sum + s.count, 0);

  const unitTotals = new Map(
    CBSE_MATHS_UNITS.map((unit) => [unit, { unit, marks: 0, questionCount: 0 }]),
  );
  const chapterTotals = new Map();
  const bloomTotals = new Map(
    BLOOM_LEVELS.map((level) => [level, { bloomLevel: level, count: 0, marks: 0 }]),
  );

  for (const q of selectedQuestions) {
    const unit = getUnit(q);
    if (!unitTotals.has(unit)) {
      unitTotals.set(unit, { unit, marks: 0, questionCount: 0 });
    }
    const uEntry = unitTotals.get(unit);
    uEntry.marks += q.marks;
    uEntry.questionCount += 1;

    const chNo = getChapterNo(q) || 0;
    const chKey = `${chNo}-${getChapterName(q)}`;
    if (!chapterTotals.has(chKey)) {
      chapterTotals.set(chKey, {
        chapterNo: chNo,
        chapter: getChapterName(q),
        unit,
        marks: 0,
        questionCount: 0,
      });
    }
    const chEntry = chapterTotals.get(chKey);
    chEntry.marks += q.marks;
    chEntry.questionCount += 1;

    if (bloomTotals.has(q.bloomLevel)) {
      const bEntry = bloomTotals.get(q.bloomLevel);
      bEntry.count += 1;
      bEntry.marks += q.marks;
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
      class: blueprint.class,
      subject: blueprint.subject,
      targetMarks,
      totalMarks: achievedMarks,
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
      marksPerUnit,
      marksPerChapter,
      bloomDistribution,
      shortfalls,
    },
  };
}

export async function createPreboardAssessment(blueprint) {
  const approvedQuestions = await Question.find({ status: "approved" })
    .populate("topicId", "chapterNo chapterNumber chapter topic unit bloomsFocus")
    .lean();

  const assembled = assemblePreboardFromPool(blueprint, approvedQuestions);

  let assessment = null;
  if (assembled.questionIds.length > 0) {
    assessment = await Assessment.create({
      title: blueprint.title,
      class: blueprint.class,
      subject: blueprint.subject,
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
