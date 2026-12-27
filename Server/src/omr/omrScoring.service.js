import crypto from "node:crypto";
import Response from "../models/Response.model.js";

/**
 * Computes a pseudonymous studentId = SHA-256(rollNumber + ":" + classSalt).
 * Never stores plain roll numbers or student names in Response records.
 */
export function hashStudentId(rollNumber, classSalt = "default-class-salt") {
  const cleanRoll = String(rollNumber || "UNKNOWN").trim();
  const cleanSalt = String(classSalt || "default-class-salt").trim();
  return crypto
    .createHash("sha256")
    .update(`${cleanRoll}:${cleanSalt}`)
    .digest("hex")
    .slice(0, 24);
}

/**
 * Scores a single scanned/reviewed OMR sheet against the assessment's set key.
 */
export function scoreOmrSheet(
  sheet,
  setKeyItems,
  { negativeMarking = 0, blankCountsAsZero = true, classSalt = "default-class-salt" } = {},
) {
  const neg = Math.max(0, Number(negativeMarking) || 0);
  const answerByQ = new Map(
    (sheet.answers || []).map((a) => [Number(a.questionNumber), a]),
  );

  let totalScore = 0;
  let maxScore = 0;
  let correctCount = 0;
  let incorrectCount = 0;
  let blankCount = 0;
  let multipleCount = 0;

  const items = setKeyItems.map((keyItem) => {
    const qNo = Number(keyItem.questionNumber);
    const maxMarks = Number(keyItem.marks || 1);
    maxScore += maxMarks;

    const detected = answerByQ.get(qNo) || { marked: "", status: "blank", confidence: 0 };
    const detStatus = detected.status || (detected.marked ? "marked" : "blank");
    const marked = String(detected.marked || "").trim().toUpperCase();
    const correctKey = String(keyItem.answerKey || "").trim().toUpperCase();

    let itemStatus = "blank";
    let marksAwarded = 0;

    if (detStatus === "multiple") {
      itemStatus = "multiple";
      multipleCount += 1;
      marksAwarded = neg > 0 ? -neg : 0;
    } else if (!marked || detStatus === "blank") {
      itemStatus = "blank";
      blankCount += 1;
      marksAwarded = blankCountsAsZero ? 0 : -neg;
    } else if (marked === correctKey) {
      itemStatus = "correct";
      correctCount += 1;
      marksAwarded = maxMarks;
    } else {
      itemStatus = "incorrect";
      incorrectCount += 1;
      marksAwarded = -neg;
    }

    totalScore += marksAwarded;

    return {
      questionNumber: qNo,
      questionId: keyItem.questionId || null,
      chapterNo: keyItem.chapterNo ?? null,
      topicId: keyItem.topicId || null,
      marked,
      correctKey,
      status: itemStatus,
      marksAwarded: Number(marksAwarded.toFixed(2)),
      maxMarks,
      confidence: Number(Number(detected.confidence ?? 1).toFixed(3)),
      flagged: Boolean(detected.flagged || itemStatus === "multiple"),
    };
  });

  return {
    studentId: hashStudentId(sheet.rollNumber, classSalt),
    setCode: String(sheet.setCode || "A").trim().toUpperCase(),
    items,
    totalScore: Number(totalScore.toFixed(2)),
    maxScore: Number(maxScore.toFixed(2)),
    correctCount,
    incorrectCount,
    blankCount,
    multipleCount,
    flags: Array.isArray(sheet.flags) ? sheet.flags.map(String) : [],
    scoringConfig: {
      negativeMarking: neg,
      blankCountsAsZero: Boolean(blankCountsAsZero),
    },
    source: "omr",
  };
}

/**
 * Saves a batch of scored sheets into Response (idempotent per assessmentId + studentId).
 */
export async function saveScoredResponses(assessmentId, scoredSheets) {
  const saved = [];
  for (const sheet of scoredSheets) {
    const doc = await Response.findOneAndUpdate(
      { assessmentId, studentId: sheet.studentId },
      { $set: { ...sheet, assessmentId } },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
    ).lean();
    saved.push(doc);
  }
  return saved;
}

/**
 * Escapes CSV cells against formula injection (=, +, -, @) and RFC 4180 quoting.
 */
function csvSafeCell(value) {
  let str = String(value ?? "");
  if (/^[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

export function buildClassResultsCsv(responses) {
  const maxQ = responses.reduce(
    (max, r) => Math.max(max, ...(r.items || []).map((i) => i.questionNumber), 0),
    0,
  );
  const headers = [
    "studentId",
    "setCode",
    "totalScore",
    "maxScore",
    "percent",
    "correct",
    "incorrect",
    "blank",
    "multiple",
    "flags",
  ];
  for (let q = 1; q <= maxQ; q += 1) {
    headers.push(`Q${q}`);
  }

  const lines = [headers.map(csvSafeCell).join(",")];
  for (const r of responses) {
    const pct = r.maxScore > 0 ? ((r.totalScore / r.maxScore) * 100).toFixed(1) : "0.0";
    const row = [
      r.studentId,
      r.setCode,
      r.totalScore,
      r.maxScore,
      pct,
      r.correctCount,
      r.incorrectCount,
      r.blankCount,
      r.multipleCount,
      (r.flags || []).join("; "),
    ];
    const itemMap = new Map((r.items || []).map((i) => [i.questionNumber, i]));
    for (let q = 1; q <= maxQ; q += 1) {
      const it = itemMap.get(q);
      row.push(it ? `${it.marked || "-"}(${it.marksAwarded})` : "");
    }
    lines.push(row.map(csvSafeCell).join(","));
  }

  return lines.join("\n");
}
