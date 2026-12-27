import {
  CBSE_GENERAL_INSTRUCTIONS,
  CBSE_MATH_STANDARD_BLUEPRINT,
  STANDARD_AR_OPTIONS,
} from "../../config/cbseMathBlueprint.js";
import { CHAPTER_TEST_PRESETS } from "../../config/chapterTestPresets.js";
import Assessment from "../../models/Assessment.model.js";
import Question from "../../models/Question.model.js";
import Topic, { BLOOM_LEVELS } from "../../models/Topic.model.js";
import { validateQuestionQuality } from "../../validators/questionQuality.validator.js";

function hasInternalChoice(q) {
  if (q.type === "case") {
    const subParts = q.caseStudy?.subParts || [];
    const partIII = subParts.find((p) => p.label === "iii") || subParts[2];
    return Boolean(partIII?.alternative?.text);
  }
  return Boolean(q.alternative?.stem);
}

/**
 * Pure chapter-wise assessment assembler.
 * Spreads approved, quality-passing questions evenly across chapters and subtopics,
 * never reuses a question, and produces per-chapter, per-topic, Bloom coverage and
 * an exact shortfall list.
 */
export function assembleChapterAssessmentFromPool(
  { chapterNos, presetKey, title },
  approvedQuestions,
  topicsInScope = [],
) {
  const preset = CHAPTER_TEST_PRESETS[presetKey];
  if (!preset) {
    const err = new Error(`Unsupported preset: ${presetKey}`);
    err.statusCode = 400;
    throw err;
  }

  const chapterSet = new Set(chapterNos.map(Number));
  const validPool = (approvedQuestions || []).filter(
    (q) =>
      q &&
      q.status === "approved" &&
      chapterSet.has(Number(q.chapterNo)) &&
      validateQuestionQuality(q).valid,
  );

  const usedIds = new Set();
  const topicPickCounts = new Map();
  const chapterPickCounts = new Map();
  const selectedQuestions = [];
  const sectionsResult = [];
  const shortfalls = [];
  let runningQuestionNo = 1;

  for (const section of preset.sections) {
    const sectionPicks = [];
    const reqChoices = Number(section.internalChoiceCount || 0);
    let choiceCount = 0;

    const slotSpecs = [];
    if (section.typeCounts && Object.keys(section.typeCounts).length > 0) {
      for (const [t, c] of Object.entries(section.typeCounts)) {
        for (let i = 0; i < Number(c); i += 1) {
          slotSpecs.push({ allowedTypes: [t], primaryType: t, marksEach: Number(section.marksEach) });
        }
      }
    } else {
      const allowedTypes = section.allowedTypes?.length ? section.allowedTypes : [section.type];
      for (let i = 0; i < Number(section.count); i += 1) {
        slotSpecs.push({ allowedTypes, primaryType: section.type, marksEach: Number(section.marksEach) });
      }
    }

    for (const slot of slotSpecs) {
      const eligible = validPool.filter(
        (q) =>
          !usedIds.has(String(q._id)) &&
          slot.allowedTypes.includes(q.type) &&
          Number(q.marks) === slot.marksEach,
      );

      if (eligible.length === 0) continue;

      // Score candidates to spread evenly across topics first, then chapters, plus internal choices
      eligible.sort((a, b) => {
        const aTopicCount = topicPickCounts.get(String(a.topicId?._id || a.topicId)) || 0;
        const bTopicCount = topicPickCounts.get(String(b.topicId?._id || b.topicId)) || 0;
        if (aTopicCount !== bTopicCount) return aTopicCount - bTopicCount;

        const aChCount = chapterPickCounts.get(Number(a.chapterNo)) || 0;
        const bChCount = chapterPickCounts.get(Number(b.chapterNo)) || 0;
        if (aChCount !== bChCount) return aChCount - bChCount;

        if (choiceCount < reqChoices) {
          const aChoice = hasInternalChoice(a) ? 1 : 0;
          const bChoice = hasInternalChoice(b) ? 1 : 0;
          if (aChoice !== bChoice) return bChoice - aChoice;
        }
        return 0;
      });

      const pick = eligible[0];
      usedIds.add(String(pick._id));
      const tId = String(pick.topicId?._id || pick.topicId || "");
      if (tId) topicPickCounts.set(tId, (topicPickCounts.get(tId) || 0) + 1);
      chapterPickCounts.set(Number(pick.chapterNo), (chapterPickCounts.get(Number(pick.chapterNo)) || 0) + 1);
      if (hasInternalChoice(pick)) choiceCount += 1;
      sectionPicks.push(pick);
    }

    // Record exact shortfalls per type in this section
    if (section.typeCounts && Object.keys(section.typeCounts).length > 0) {
      for (const [reqType, reqCount] of Object.entries(section.typeCounts)) {
        const got = sectionPicks.filter((q) => q.type === reqType).length;
        if (got < Number(reqCount)) {
          const missing = Number(reqCount) - got;
          shortfalls.push({
            scope: "section_type",
            section: section.name,
            chapterNos: [...chapterSet].sort((a, b) => a - b),
            type: reqType,
            marksEach: Number(section.marksEach),
            requested: Number(reqCount),
            fulfilled: got,
            missing,
            message: `${section.name} needs ${missing} more approved ${reqType} (${section.marksEach}m) question(s) in chapter(s) ${[...chapterSet].join(", ")}.`,
          });
        }
      }
    } else if (sectionPicks.length < Number(section.count)) {
      const missing = Number(section.count) - sectionPicks.length;
      shortfalls.push({
        scope: "section",
        section: section.name,
        chapterNos: [...chapterSet].sort((a, b) => a - b),
        type: section.type,
        marksEach: Number(section.marksEach),
        requested: Number(section.count),
        fulfilled: sectionPicks.length,
        missing,
        message: `${section.name} needs ${missing} more approved ${section.type} (${section.marksEach}m) question(s) in chapter(s) ${[...chapterSet].join(", ")}.`,
      });
    }

    if (reqChoices > 0 && choiceCount < reqChoices) {
      shortfalls.push({
        scope: "internal_choice",
        section: section.name,
        chapterNos: [...chapterSet].sort((a, b) => a - b),
        type: section.type,
        marksEach: Number(section.marksEach),
        requested: reqChoices,
        fulfilled: choiceCount,
        missing: reqChoices - choiceCount,
        message: `${section.name} needs ${reqChoices - choiceCount} more ${section.type} question(s) with internal choice (OR alternative).`,
      });
    }

    const formatted = sectionPicks.map((q) => {
      const qNum = runningQuestionNo;
      runningQuestionNo += 1;
      selectedQuestions.push(q);
      return {
        questionNumber: qNum,
        _id: q._id,
        topicId: q.topicId?._id || q.topicId || null,
        topicKey: q.topicId?.topicKey || "",
        topic: q.topicId?.topic || "",
        chapterNo: q.chapterNo,
        chapter: q.topicId?.chapter || `Chapter ${q.chapterNo}`,
        unit: q.unit,
        type: q.type,
        stem: q.stem || q.text || "",
        text: q.stem || q.text || "",
        options: q.options || [],
        answerKey: q.answerKey || q.answer || "",
        answer: q.answerKey || q.answer || "",
        solutionSteps: q.solutionSteps || [],
        markingScheme: q.markingScheme || [],
        figureSpec: q.figureSpec || null,
        assertion: q.assertion || null,
        reason: q.reason || null,
        caseStudy: q.caseStudy || null,
        alternative: q.alternative || null,
        marks: Number(q.marks),
        competencyBased: Boolean(q.competencyBased),
        bloomLevel: q.bloomLevel,
      };
    });

    sectionsResult.push({
      name: section.name,
      label: section.label,
      marksFormula: section.marksFormula,
      type: section.type,
      allowedTypes: section.allowedTypes || [section.type],
      requestedCount: Number(section.count),
      fulfilledCount: formatted.length,
      marksEach: Number(section.marksEach),
      sectionTargetMarks: Number(section.count) * Number(section.marksEach),
      sectionAchievedMarks: formatted.reduce((s, q) => s + q.marks, 0),
      questions: formatted,
    });
  }

  const targetMarks = preset.totalMarks;
  const achievedMarks = selectedQuestions.reduce((s, q) => s + Number(q.marks), 0);
  const requestedQuestions = preset.sections.reduce((s, sec) => s + Number(sec.count), 0);

  // Per-chapter coverage
  const perChapterMap = new Map(
    [...chapterSet]
      .sort((a, b) => a - b)
      .map((chNo) => [chNo, { chapterNo: chNo, chapter: `Chapter ${chNo}`, questionCount: 0, marks: 0 }]),
  );
  for (const t of topicsInScope) {
    if (perChapterMap.has(t.chapterNo)) {
      perChapterMap.get(t.chapterNo).chapter = t.chapter;
    }
  }

  // Per-topic coverage
  const perTopicMap = new Map(
    topicsInScope.map((t) => [
      String(t._id),
      {
        topicId: String(t._id),
        topicKey: t.topicKey,
        chapterNo: t.chapterNo,
        chapter: t.chapter,
        topic: t.topic,
        questionCount: 0,
        marks: 0,
      },
    ]),
  );

  const bloomMap = new Map(
    BLOOM_LEVELS.map((lvl) => [lvl, { bloomLevel: lvl, count: 0, marks: 0 }]),
  );

  for (const q of selectedQuestions) {
    const chEntry = perChapterMap.get(Number(q.chapterNo));
    if (chEntry) {
      chEntry.questionCount += 1;
      chEntry.marks += Number(q.marks);
      if (q.topicId?.chapter) chEntry.chapter = q.topicId.chapter;
    }

    const tId = String(q.topicId?._id || q.topicId || "");
    if (tId) {
      if (!perTopicMap.has(tId)) {
        perTopicMap.set(tId, {
          topicId: tId,
          topicKey: q.topicId?.topicKey || "",
          chapterNo: q.chapterNo,
          chapter: q.topicId?.chapter || `Chapter ${q.chapterNo}`,
          topic: q.topicId?.topic || "Subtopic",
          questionCount: 0,
          marks: 0,
        });
      }
      const tEntry = perTopicMap.get(tId);
      tEntry.questionCount += 1;
      tEntry.marks += Number(q.marks);
    }

    if (bloomMap.has(q.bloomLevel)) {
      const b = bloomMap.get(q.bloomLevel);
      b.count += 1;
      b.marks += Number(q.marks);
    }
  }

  const paperTitle =
    title ||
    `CBSE Class X Mathematics — ${preset.label} (Ch. ${[...chapterSet].sort((a, b) => a - b).join(", ")})`;

  return {
    paper: {
      title: paperTitle,
      schoolName: CBSE_MATH_STANDARD_BLUEPRINT.schoolName,
      class: "Class X",
      subject: "Mathematics (Standard)",
      subjectCode: "041",
      preset: presetKey,
      durationMinutes: preset.durationMinutes,
      generalInstructions: CBSE_GENERAL_INSTRUCTIONS,
      standardAssertionReasonOptions: STANDARD_AR_OPTIONS,
      targetMarks,
      totalMarks: achievedMarks,
      totalQuestions: selectedQuestions.length,
      sections: sectionsResult,
    },
    questionIds: selectedQuestions.map((q) => q._id),
    coverageReport: {
      preset: presetKey,
      isComplete: shortfalls.length === 0,
      targetMarks,
      achievedMarks,
      missingMarks: Math.max(0, targetMarks - achievedMarks),
      requestedQuestions,
      selectedQuestions: selectedQuestions.length,
      perChapter: [...perChapterMap.values()],
      perTopic: [...perTopicMap.values()],
      bloomDistribution: [...bloomMap.values()],
      shortfalls,
    },
  };
}

export async function createChapterAssessment({ chapterNos, preset, title }) {
  const effectiveChapters =
    preset === "full-syllabus" && (!chapterNos || chapterNos.length === 0)
      ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]
      : chapterNos;

  const [topicsInScope, approvedQuestions] = await Promise.all([
    Topic.find({ subject: "Mathematics", chapterNo: { $in: effectiveChapters } })
      .sort({ chapterNo: 1, topicKey: 1 })
      .lean(),
    Question.find({ status: "approved", chapterNo: { $in: effectiveChapters } })
      .populate("topicId", "topicKey chapterNo chapter topic unit bloomsFocus")
      .lean(),
  ]);

  const assembled = assembleChapterAssessmentFromPool(
    { chapterNos: effectiveChapters, presetKey: preset, title },
    approvedQuestions,
    topicsInScope,
  );

  const presetDef = CHAPTER_TEST_PRESETS[preset];
  let assessment = null;
  if (assembled.questionIds.length > 0) {
    assessment = await Assessment.create({
      title: assembled.paper.title,
      class: "Class X",
      subject: "Mathematics (Standard)",
      blueprint: {
        sections: presetDef.sections.map((s) => ({
          name: s.name,
          type: s.type,
          allowedTypes: s.allowedTypes,
          count: s.count,
          marksEach: s.marksEach,
          chapters: effectiveChapters,
        })),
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
