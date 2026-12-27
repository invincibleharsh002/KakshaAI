/**
 * Single source of truth for KakshaAI OMR sheet geometry on A4 (210 mm × 297 mm).
 * Coordinate system: origin (0, 0) at top-left of A4 page, +x rightwards, +y downwards (in mm).
 * Both the PDF generator (Server) and OMR reader (Browser / Node selftest) consume this exact JSON.
 */

export const OMR_LAYOUT_VERSION = "1.0.0";
export const A4_WIDTH_MM = 210;
export const A4_HEIGHT_MM = 297;
export const FIDUCIAL_SIZE_MM = 10;
export const BUBBLE_DIAMETER_MM = 4.5;
export const BUBBLE_RADIUS_MM = BUBBLE_DIAMETER_MM / 2;
export const ROW_PITCH_MM = 7;
export const OPTION_LETTERS = ["A", "B", "C", "D"];
export const OPTION_TYPE_MAP = {
  ABCD: ["A", "B", "C", "D"],
  ABCDE: ["A", "B", "C", "D", "E"],
  ABC: ["A", "B", "C"],
  TF: ["T", "F"],
  1234: ["1", "2", "3", "4"],
};

/**
 * Generates a deterministic A4 OMR layout specification in millimetres.
 */
export function buildOmrLayout({
  questionCount = 20,
  optionsPerQuestion = 4,
  optionType = "ABCD",
  rollDigits = 6,
  setCodes = ["A", "B", "C", "D"],
} = {}) {
  const qCount = Math.min(Math.max(Number(questionCount) || 20, 1), 60);
  const normalizedType = String(optionType || "ABCD").trim().toUpperCase();
  const mappedLabels = OPTION_TYPE_MAP[normalizedType];
  const optCount = mappedLabels
    ? mappedLabels.length
    : Math.min(Math.max(Number(optionsPerQuestion) || 4, 2), 5);
  const digits = Math.min(Math.max(Number(rollDigits) || 6, 4), 8);
  const sets =
    Array.isArray(setCodes) && setCodes.length > 0
      ? setCodes.slice(0, 4).map((s) => String(s).trim().toUpperCase().slice(0, 1))
      : ["A", "B", "C", "D"];

  const optionLabels = mappedLabels
    ? [...mappedLabels]
    : ["A", "B", "C", "D", "E"].slice(0, optCount);

  // 4 solid corner fiducial squares (10 mm × 10 mm), inset 8 mm from page borders
  const inset = 8;
  const fiducials = {
    sizeMm: FIDUCIAL_SIZE_MM,
    topLeft: {
      x: inset,
      y: inset,
      width: FIDUCIAL_SIZE_MM,
      height: FIDUCIAL_SIZE_MM,
      cx: inset + FIDUCIAL_SIZE_MM / 2,
      cy: inset + FIDUCIAL_SIZE_MM / 2,
    },
    topRight: {
      x: A4_WIDTH_MM - inset - FIDUCIAL_SIZE_MM,
      y: inset,
      width: FIDUCIAL_SIZE_MM,
      height: FIDUCIAL_SIZE_MM,
      cx: A4_WIDTH_MM - inset - FIDUCIAL_SIZE_MM / 2,
      cy: inset + FIDUCIAL_SIZE_MM / 2,
    },
    bottomLeft: {
      x: inset,
      y: A4_HEIGHT_MM - inset - FIDUCIAL_SIZE_MM,
      width: FIDUCIAL_SIZE_MM,
      height: FIDUCIAL_SIZE_MM,
      cx: inset + FIDUCIAL_SIZE_MM / 2,
      cy: A4_HEIGHT_MM - inset - FIDUCIAL_SIZE_MM / 2,
    },
    bottomRight: {
      x: A4_WIDTH_MM - inset - FIDUCIAL_SIZE_MM,
      y: A4_HEIGHT_MM - inset - FIDUCIAL_SIZE_MM,
      width: FIDUCIAL_SIZE_MM,
      height: FIDUCIAL_SIZE_MM,
      cx: A4_WIDTH_MM - inset - FIDUCIAL_SIZE_MM / 2,
      cy: A4_HEIGHT_MM - inset - FIDUCIAL_SIZE_MM / 2,
    },
  };

  // Header & QR regions
  const headerRegion = { x: 22, y: 10, width: 132, height: 34 };
  const qrRegion = { x: 158, y: 10, width: 30, height: 30 };

  // Roll number bubble grid (digits 0-9 per column)
  const rollStartX = 32;
  const rollColPitch = 9.5;
  const rollStartY = 58;
  const rollRegion = {
    x: 22,
    y: 46,
    width: Math.max(70, digits * rollColPitch + 18),
    height: 82,
    digits,
    columns: [],
  };

  for (let col = 0; col < digits; col += 1) {
    const cx = Number((rollStartX + col * rollColPitch).toFixed(2));
    const bubbles = [];
    for (let digit = 0; digit <= 9; digit += 1) {
      bubbles.push({
        digit,
        cx,
        cy: Number((rollStartY + digit * ROW_PITCH_MM).toFixed(2)),
        r: BUBBLE_RADIUS_MM,
        diameter: BUBBLE_DIAMETER_MM,
      });
    }
    rollRegion.columns.push({
      columnIndex: col,
      boxX: Number((cx - 4).toFixed(2)),
      boxY: 48,
      boxWidth: 8,
      boxHeight: 6,
      bubbles,
    });
  }

  // Set code bubbles
  const setStartX = 122;
  const setColPitch = 15;
  const setRegion = {
    x: 110,
    y: 46,
    width: 78,
    height: 24,
    bubbles: sets.map((code, idx) => ({
      code,
      cx: Number((setStartX + idx * setColPitch).toFixed(2)),
      cy: 61,
      r: BUBBLE_RADIUS_MM,
      diameter: BUBBLE_DIAMETER_MM,
    })),
  };

  const instructionsRegion = { x: 110, y: 74, width: 78, height: 54 };

  // Answer grid: up to 3 columns × 20 rows (max 60 objective questions)
  const rowsPerColumn = 20;
  const columnCount = Math.min(3, Math.ceil(qCount / rowsPerColumn));
  const colWidthMm = 55;
  const colGapMm = 3;
  const gridStartX = 20;
  const gridStartY = 140;
  const optionPitchMm = optCount >= 5 ? 7.6 : 9.2;
  const firstBubbleOffsetMm = optCount >= 5 ? 13.5 : 16;

  const answerRegion = {
    x: gridStartX,
    y: 132,
    width: 170,
    height: 142,
    columnCount,
    rowsPerColumn,
    rowPitchMm: ROW_PITCH_MM,
    bubbleDiameterMm: BUBBLE_DIAMETER_MM,
    questions: [],
  };

  for (let qIdx = 0; qIdx < qCount; qIdx += 1) {
    const colIdx = Math.floor(qIdx / rowsPerColumn);
    const rowIdx = qIdx % rowsPerColumn;
    const colBaseX = gridStartX + colIdx * (colWidthMm + colGapMm);
    const cy = Number((gridStartY + rowIdx * ROW_PITCH_MM).toFixed(2));

    const bubbles = optionLabels.map((key, optIdx) => ({
      key,
      cx: Number((colBaseX + firstBubbleOffsetMm + optIdx * optionPitchMm).toFixed(2)),
      cy,
      r: BUBBLE_RADIUS_MM,
      diameter: BUBBLE_DIAMETER_MM,
    }));

    answerRegion.questions.push({
      questionNumber: qIdx + 1,
      columnIndex: colIdx,
      rowIndex: rowIdx,
      labelX: Number((colBaseX + 2).toFixed(2)),
      cy,
      bubbles,
    });
  }

  return {
    layoutVersion: OMR_LAYOUT_VERSION,
    page: {
      format: "A4",
      widthMm: A4_WIDTH_MM,
      heightMm: A4_HEIGHT_MM,
    },
    config: {
      questionCount: qCount,
      optionsPerQuestion: optCount,
      optionType: mappedLabels ? normalizedType : "ABCD",
      optionLabels,
      rollDigits: digits,
      setCodes: sets,
      bubbleDiameterMm: BUBBLE_DIAMETER_MM,
      rowPitchMm: ROW_PITCH_MM,
    },
    fiducials,
    headerRegion,
    qrRegion,
    rollRegion,
    setRegion,
    instructionsRegion,
    answerRegion,
  };
}
