import crypto from "node:crypto";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";
import { A4_HEIGHT_MM, A4_WIDTH_MM, OPTION_LETTERS } from "./layout.js";

const MM_TO_PT = 72 / 25.4;

function mm(val) {
  return val * MM_TO_PT;
}

// Convert top-left origin yMm (downwards) to pdf-lib bottom-left origin yPt (upwards)
function pdfY(yMm) {
  return (A4_HEIGHT_MM - yMm) * MM_TO_PT;
}

function deterministicShuffle(items, seedString) {
  const arr = [...items];
  const hash = crypto.createHash("sha256").update(seedString).digest();
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = hash[i % hash.length] % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Builds per-set option shuffle mappings and answer keys for objective questions (MCQ & Assertion-Reason).
 * Set A keeps original order; Sets B/C/D shuffle MCQ option order while preserving exact key mapping.
 * Assertion-Reason options stay fixed (A..D) per CBSE convention.
 */
export function buildOmrSetMappings(assessmentId, objectiveQuestions, setCodes = ["A", "B", "C", "D"]) {
  const sets = {};

  for (const setCode of setCodes) {
    const items = objectiveQuestions.map((q, idx) => {
      const qNo = idx + 1;
      const baseKey = String(q.answerKey || q.answer || "A")
        .trim()
        .toUpperCase()
        .replace(/[^A-D]/g, "")
        .slice(0, 1) || "A";

      let permutation = [...OPTION_LETTERS];
      if (setCode !== "A" && q.type === "mcq") {
        permutation = deterministicShuffle(
          OPTION_LETTERS,
          `${assessmentId}:${setCode}:${qNo}:${q._id || qNo}`,
        );
      }

      // permutation[newIdx] = originalLetter -> find which newLetter holds baseKey
      const newIdx = permutation.indexOf(baseKey);
      const mappedAnswerKey = OPTION_LETTERS[newIdx >= 0 ? newIdx : 0];

      return {
        questionNumber: qNo,
        questionId: q._id ? String(q._id) : null,
        chapterNo: q.chapterNo ?? null,
        topicId: q.topicId?._id ? String(q.topicId._id) : q.topicId ? String(q.topicId) : null,
        type: q.type,
        marks: Number(q.marks || 1),
        originalAnswerKey: baseKey,
        answerKey: mappedAnswerKey,
        optionPermutation: permutation,
      };
    });

    sets[setCode] = {
      setCode,
      questionCount: items.length,
      items,
    };
  }

  return sets;
}

/**
 * Generates a print-ready, high-contrast black-and-white A4 OMR PDF from the layout JSON.
 */
export async function generateOmrPdfBuffer({
  assessmentId = "CUSTOM",
  title = "OMR ANSWER SHEET",
  schoolName = "KakshaAI Examination",
  subjectName = "Mathematics",
  classSection = "",
  assessmentNumber = "",
  totalMarks = "",
  examDate = "",
  layout,
  setCode = "A",
}) {
  const doc = await PDFDocument.create();
  const page = doc.addPage([mm(A4_WIDTH_MM), mm(A4_HEIGHT_MM)]);
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);

  const black = rgb(0, 0, 0);
  const white = rgb(1, 1, 1);

  // 1. Four solid 10 mm corner fiducial squares
  const corners = [
    layout.fiducials.topLeft,
    layout.fiducials.topRight,
    layout.fiducials.bottomLeft,
    layout.fiducials.bottomRight,
  ];
  for (const c of corners) {
    page.drawRectangle({
      x: mm(c.x),
      y: pdfY(c.y + c.height),
      width: mm(c.width),
      height: mm(c.height),
      color: black,
    });
  }

  // 2. Header region (School Name, Subject, Assessment No., Total Marks, Date, Student Name, Class & Section, Roll No.)
  const h = layout.headerRegion;
  page.drawRectangle({
    x: mm(h.x),
    y: pdfY(h.y + h.height),
    width: mm(h.width),
    height: mm(h.height),
    borderColor: black,
    borderWidth: 1,
  });

  // Top bar: School Name + Set Code badge
  page.drawText(String(schoolName || "KAKSHAAI EXAMINATION").slice(0, 48).toUpperCase(), {
    x: mm(h.x + 2.5),
    y: pdfY(h.y + 5.2),
    size: 9.5,
    font: fontBold,
    color: black,
  });
  page.drawText(`SET ${setCode}`, {
    x: mm(h.x + h.width - 16),
    y: pdfY(h.y + 5.2),
    size: 8.5,
    font: fontBold,
    color: black,
  });
  page.drawLine({
    start: { x: mm(h.x), y: pdfY(h.y + 7.2) },
    end: { x: mm(h.x + h.width), y: pdfY(h.y + 7.2) },
    thickness: 0.7,
    color: black,
  });

  // Helper to draw a labelled column box inside the header
  const drawHeaderCell = (cx, cy, cw, ch, label, value = "") => {
    page.drawRectangle({
      x: mm(cx),
      y: pdfY(cy + ch),
      width: mm(cw),
      height: mm(ch),
      borderColor: black,
      borderWidth: 0.55,
    });
    page.drawText(label, {
      x: mm(cx + 1.5),
      y: pdfY(cy + 3.0),
      size: 6,
      font: fontBold,
      color: black,
    });
    if (String(value).trim()) {
      page.drawText(String(value).trim().slice(0, 26), {
        x: mm(cx + 1.5),
        y: pdfY(cy + ch - 1.6),
        size: 7.5,
        font: fontRegular,
        color: black,
      });
    }
  };

  // Row 1 (y: h.y + 7.2 .. h.y + 18.2): Subject | Assessment No. | Total Marks | Date
  const row1Y = h.y + 7.2;
  const row1H = 10.5;
  drawHeaderCell(h.x, row1Y, 46, row1H, "SUBJECT", subjectName || title);
  drawHeaderCell(h.x + 46, row1Y, 32, row1H, "ASSESSMENT NO.", assessmentNumber);
  drawHeaderCell(
    h.x + 78,
    row1Y,
    24,
    row1H,
    "TOTAL MARKS",
    totalMarks !== "" && totalMarks !== null && totalMarks !== undefined ? String(totalMarks) : "",
  );
  drawHeaderCell(h.x + 102, row1Y, 30, row1H, "DATE", examDate);

  // Row 2 (y: h.y + 17.7 .. h.y + 28.7): Student Name | Class & Section | Roll Number
  const row2Y = row1Y + row1H;
  const row2H = 11.0;
  drawHeaderCell(h.x, row2Y, 64, row2H, "STUDENT NAME");
  drawHeaderCell(h.x + 64, row2Y, 34, row2H, "CLASS & SECTION", classSection);
  drawHeaderCell(h.x + 98, row2Y, 34, row2H, "ROLL NUMBER");

  // Bottom instruction strip inside header
  page.drawText("Use a black/blue pen, fill the bubble completely. Print at 100% scale (no Fit to Page).", {
    x: mm(h.x + 2.5),
    y: pdfY(h.y + h.height - 1.6),
    size: 6.8,
    font: fontRegular,
    color: black,
  });

  // 3. QR code area
  const qrPayload = JSON.stringify({
    assessmentId: String(assessmentId),
    layoutVersion: layout.layoutVersion,
    setCode,
  });
  const qrPngBuffer = await QRCode.toBuffer(qrPayload, {
    type: "png",
    errorCorrectionLevel: "M",
    margin: 1,
    width: 240,
    color: { dark: "#000000", light: "#FFFFFF" },
  });
  const qrImage = await doc.embedPng(qrPngBuffer);
  const qr = layout.qrRegion;
  page.drawImage(qrImage, {
    x: mm(qr.x),
    y: pdfY(qr.y + qr.height),
    width: mm(qr.width),
    height: mm(qr.height),
  });
  page.drawRectangle({
    x: mm(qr.x),
    y: pdfY(qr.y + qr.height),
    width: mm(qr.width),
    height: mm(qr.height),
    borderColor: black,
    borderWidth: 0.7,
  });

  // 4. Roll Number Bubble Grid
  const rr = layout.rollRegion;
  page.drawRectangle({
    x: mm(rr.x),
    y: pdfY(rr.y + rr.height),
    width: mm(rr.width),
    height: mm(rr.height),
    borderColor: black,
    borderWidth: 0.9,
  });
  page.drawText("ROLL NUMBER", {
    x: mm(rr.x + 3),
    y: pdfY(rr.y + 4.5),
    size: 8,
    font: fontBold,
    color: black,
  });

  for (const col of rr.columns) {
    page.drawRectangle({
      x: mm(col.boxX),
      y: pdfY(col.boxY + col.boxHeight),
      width: mm(col.boxWidth),
      height: mm(col.boxHeight),
      borderColor: black,
      borderWidth: 0.7,
    });

    for (const b of col.bubbles) {
      page.drawCircle({
        x: mm(b.cx),
        y: pdfY(b.cy),
        size: mm(b.r),
        borderColor: black,
        borderWidth: 0.85,
        color: white,
      });
      page.drawText(String(b.digit), {
        x: mm(b.cx - 1.05),
        y: pdfY(b.cy + 1.15),
        size: 6.5,
        font: fontRegular,
        color: black,
      });
    }
  }

  // 5. Set Code Bubbles
  const sr = layout.setRegion;
  page.drawRectangle({
    x: mm(sr.x),
    y: pdfY(sr.y + sr.height),
    width: mm(sr.width),
    height: mm(sr.height),
    borderColor: black,
    borderWidth: 0.9,
  });
  page.drawText(`SET CODE (Sheet Set: ${setCode})`, {
    x: mm(sr.x + 3),
    y: pdfY(sr.y + 5.5),
    size: 8,
    font: fontBold,
    color: black,
  });
  for (const b of sr.bubbles) {
    page.drawCircle({
      x: mm(b.cx),
      y: pdfY(b.cy),
      size: mm(b.r),
      borderColor: black,
      borderWidth: 0.95,
      color: white,
    });
    page.drawText(b.code, {
      x: mm(b.cx - 1.3),
      y: pdfY(b.cy + 1.2),
      size: 7,
      font: fontBold,
      color: black,
    });
  }

  // 6. Instructions Box
  const ir = layout.instructionsRegion;
  page.drawRectangle({
    x: mm(ir.x),
    y: pdfY(ir.y + ir.height),
    width: mm(ir.width),
    height: mm(ir.height),
    borderColor: black,
    borderWidth: 0.9,
  });
  const lines = [
    "MARKING INSTRUCTIONS",
    "1. Use a black or dark blue ballpoint pen.",
    "2. Fill the bubble completely and darkly.",
    "3. Mark ONLY ONE bubble per question.",
    "4. Do not make stray marks near corners.",
    "5. Fill your 6-digit Roll No. & Set Code.",
  ];
  lines.forEach((line, idx) => {
    page.drawText(line, {
      x: mm(ir.x + 3),
      y: pdfY(ir.y + 7 + idx * 7.5),
      size: idx === 0 ? 8 : 7.2,
      font: idx === 0 ? fontBold : fontRegular,
      color: black,
    });
  });

  // 7. Answer Grid (up to 3 columns, max 60 questions)
  const ar = layout.answerRegion;
  page.drawRectangle({
    x: mm(ar.x - 2),
    y: pdfY(ar.y + ar.height),
    width: mm(ar.width + 4),
    height: mm(ar.height),
    borderColor: black,
    borderWidth: 0.9,
  });
  page.drawText("OBJECTIVE ANSWERS (MCQ & ASSERTION-REASON)", {
    x: mm(ar.x + 1),
    y: pdfY(ar.y + 4.5),
    size: 8,
    font: fontBold,
    color: black,
  });

  for (const q of ar.questions) {
    page.drawText(String(q.questionNumber).padStart(2, " "), {
      x: mm(q.labelX),
      y: pdfY(q.cy + 1.2),
      size: 7.5,
      font: fontBold,
      color: black,
    });
    for (const b of q.bubbles) {
      page.drawCircle({
        x: mm(b.cx),
        y: pdfY(b.cy),
        size: mm(b.r),
        borderColor: black,
        borderWidth: 0.85,
        color: white,
      });
      page.drawText(b.key, {
        x: mm(b.cx - 1.2),
        y: pdfY(b.cy + 1.15),
        size: 6.5,
        font: fontRegular,
        color: black,
      });
    }
  }

  const bytes = await doc.save();
  return Buffer.from(bytes);
}

/**
 * Generates a clean black-and-white A4 Answer Key PDF for a given Set Code.
 */
export async function generateAnswerKeyPdfBuffer({ title, setCode, keyItems }) {
  const doc = await PDFDocument.create();
  const page = doc.addPage([mm(A4_WIDTH_MM), mm(A4_HEIGHT_MM)]);
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const black = rgb(0, 0, 0);

  page.drawText(`OMR ANSWER KEY — SET ${setCode}`, {
    x: mm(20),
    y: pdfY(22),
    size: 14,
    font: fontBold,
    color: black,
  });
  page.drawText(String(title || "CBSE Class X Mathematics (Standard)").slice(0, 80), {
    x: mm(20),
    y: pdfY(30),
    size: 10,
    font: fontRegular,
    color: black,
  });

  const rowsPerCol = 25;
  keyItems.forEach((item, idx) => {
    const col = Math.floor(idx / rowsPerCol);
    const row = idx % rowsPerCol;
    const x = 20 + col * 62;
    const y = 44 + row * 8.5;
    page.drawText(
      `Q${String(item.questionNumber).padStart(2, "0")}:  (${item.answerKey})   [${item.marks}m]`,
      {
        x: mm(x),
        y: pdfY(y),
        size: 9.5,
        font: fontRegular,
        color: black,
      },
    );
  });

  const bytes = await doc.save();
  return Buffer.from(bytes);
}
