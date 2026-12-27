/**
 * Synthetic OMR Reader Self-Test (`npm run omr:selftest`)
 *
 * Generates synthetic filled A4 OMR sheets from `buildOmrLayout()`, applies
 * rotation (up to ±5°), perspective skew, 3x3 blur, pixel noise, and light-fill
 * variations, then runs the shared OMR CV reader (`shared/omrReaderCore.js`)
 * and reports bubble classification accuracy, roll-number decode accuracy,
 * and a confusion breakdown. Exits non-zero if accuracy < 99%.
 */

import { buildOmrLayout } from "../src/omr/layout.js";
import {
  computeHomography,
  gaussianBlur3x3,
  readOmrFromGrayscale,
  warpPerspectiveGray,
} from "../../shared/omrReaderCore.js";

function createRng(seed = 20260401) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drawFilledRect(gray, w, h, x0, y0, rw, rh, val) {
  const ix0 = Math.max(0, Math.floor(x0));
  const iy0 = Math.max(0, Math.floor(y0));
  const ix1 = Math.min(w - 1, Math.ceil(x0 + rw));
  const iy1 = Math.min(h - 1, Math.ceil(y0 + rh));
  for (let y = iy0; y <= iy1; y += 1) {
    const row = y * w;
    for (let x = ix0; x <= ix1; x += 1) {
      gray[row + x] = val;
    }
  }
}

function drawCircleOutline(gray, w, h, cx, cy, r, thickness, val) {
  const rOuter2 = (r + thickness / 2) ** 2;
  const rInner2 = Math.max(0, r - thickness / 2) ** 2;
  const ix0 = Math.max(0, Math.floor(cx - r - thickness));
  const ix1 = Math.min(w - 1, Math.ceil(cx + r + thickness));
  const iy0 = Math.max(0, Math.floor(cy - r - thickness));
  const iy1 = Math.min(h - 1, Math.ceil(cy + r + thickness));

  for (let y = iy0; y <= iy1; y += 1) {
    const dy = y - cy;
    const row = y * w;
    for (let x = ix0; x <= ix1; x += 1) {
      const dx = x - cx;
      const d2 = dx * dx + dy * dy;
      if (d2 >= rInner2 && d2 <= rOuter2) {
        gray[row + x] = Math.min(gray[row + x], val);
      }
    }
  }
}

function drawFilledCircle(gray, w, h, cx, cy, r, val) {
  const r2 = r * r;
  const ix0 = Math.max(0, Math.floor(cx - r));
  const ix1 = Math.min(w - 1, Math.ceil(cx + r));
  const iy0 = Math.max(0, Math.floor(cy - r));
  const iy1 = Math.min(h - 1, Math.ceil(cy + r));

  for (let y = iy0; y <= iy1; y += 1) {
    const dy = y - cy;
    const row = y * w;
    for (let x = ix0; x <= ix1; x += 1) {
      const dx = x - cx;
      if (dx * dx + dy * dy <= r2) {
        gray[row + x] = Math.min(gray[row + x], val);
      }
    }
  }
}

function renderSyntheticSheet(layout, pxPerMm, rng) {
  const w = Math.round(layout.page.widthMm * pxPerMm);
  const h = Math.round(layout.page.heightMm * pxPerMm);
  const gray = new Uint8Array(w * h);
  gray.fill(248);

  // 1. Draw 4 solid corner fiducial squares
  const corners = [
    layout.fiducials.topLeft,
    layout.fiducials.topRight,
    layout.fiducials.bottomLeft,
    layout.fiducials.bottomRight,
  ];
  for (const c of corners) {
    drawFilledRect(gray, w, h, c.x * pxPerMm, c.y * pxPerMm, c.width * pxPerMm, c.height * pxPerMm, 12);
  }

  // Simulate pen/pencil darkness per sheet (dark pen 20 -> light fill 110)
  const sheetInkBase = Math.round(20 + rng() * 80);

  const fillBubble = (b) => {
    const jitterX = (rng() - 0.5) * 0.35 * pxPerMm;
    const jitterY = (rng() - 0.5) * 0.35 * pxPerMm;
    const fillRadius = b.r * pxPerMm * (0.82 + rng() * 0.14);
    const ink = Math.min(120, Math.max(15, sheetInkBase + Math.round((rng() - 0.5) * 20)));
    drawFilledCircle(gray, w, h, b.cx * pxPerMm + jitterX, b.cy * pxPerMm + jitterY, fillRadius, ink);
  };

  // 2. Roll number bubbles
  const truthRollDigits = [];
  for (const col of layout.rollRegion.columns) {
    const chosenDigit = Math.floor(rng() * 10);
    truthRollDigits.push(chosenDigit);
    for (const b of col.bubbles) {
      drawCircleOutline(gray, w, h, b.cx * pxPerMm, b.cy * pxPerMm, b.r * pxPerMm, 1.4, 38);
      if (b.digit === chosenDigit) fillBubble(b);
    }
  }
  const truthRollNumber = truthRollDigits.join("");

  // 3. Set code bubbles
  const setChoices = layout.setRegion.bubbles.map((b) => b.code);
  const truthSetCode = setChoices[Math.floor(rng() * setChoices.length)];
  for (const b of layout.setRegion.bubbles) {
    drawCircleOutline(gray, w, h, b.cx * pxPerMm, b.cy * pxPerMm, b.r * pxPerMm, 1.4, 38);
    if (b.code === truthSetCode) fillBubble(b);
  }

  // 4. Answer bubbles (~90% single, ~5% blank, ~5% multiple)
  const optionKeys = layout.config.optionLabels;
  const truthAnswers = [];
  for (const q of layout.answerRegion.questions) {
    const p = rng();
    let truthStatus = "marked";
    let markedKeys = [];
    if (p < 0.05) {
      truthStatus = "blank";
    } else if (p < 0.1) {
      truthStatus = "multiple";
      const i1 = Math.floor(rng() * optionKeys.length);
      let i2 = Math.floor(rng() * (optionKeys.length - 1));
      if (i2 >= i1) i2 += 1;
      markedKeys = [optionKeys[Math.min(i1, i2)], optionKeys[Math.max(i1, i2)]];
    } else {
      truthStatus = "marked";
      markedKeys = [optionKeys[Math.floor(rng() * optionKeys.length)]];
    }

    for (const b of q.bubbles) {
      drawCircleOutline(gray, w, h, b.cx * pxPerMm, b.cy * pxPerMm, b.r * pxPerMm, 1.4, 38);
      if (markedKeys.includes(b.key)) fillBubble(b);
    }

    truthAnswers.push({
      questionNumber: q.questionNumber,
      status: truthStatus,
      marked: markedKeys.join(""),
      markedSet: new Set(markedKeys),
    });
  }

  return { gray, width: w, height: h, truthRollNumber, truthSetCode, truthAnswers };
}

function degradeSheet(cleanGray, w, h, rng) {
  // Rotation up to ±5 degrees + slight scale-down + perspective corner skew
  const angleDeg = (rng() * 10 - 5);
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const scale = 0.88 + rng() * 0.04;

  const cx = w / 2;
  const cy = h / 2;

  const cleanCorners = [
    [0, 0],
    [w - 1, 0],
    [w - 1, h - 1],
    [0, h - 1],
  ];

  // Map clean corners into degraded camera frame
  const cameraCorners = cleanCorners.map(([x, y]) => {
    const dx = (x - cx) * scale;
    const dy = (y - cy) * scale;
    const rx = dx * cos - dy * sin + cx + (rng() - 0.5) * 16;
    const ry = dx * sin + dy * cos + cy + (rng() - 0.5) * 16;
    return [rx, ry];
  });

  // Homography maps camera pixel -> clean pixel for warpPerspectiveGray
  const H = computeHomography(cameraCorners, cleanCorners);
  let degraded = warpPerspectiveGray(cleanGray, w, h, w, h, H);

  // Blur pass
  degraded = gaussianBlur3x3(degraded, w, h);

  // Additive noise + mild lighting gradient
  const noiseAmp = 8 + rng() * 10;
  const gradX = (rng() - 0.5) * 20;
  const gradY = (rng() - 0.5) * 20;
  for (let y = 0; y < h; y += 1) {
    const ny = y / h - 0.5;
    const row = y * w;
    for (let x = 0; x < w; x += 1) {
      const nx = x / w - 0.5;
      const noise = (rng() - 0.5) * 2 * noiseAmp;
      const v = degraded[row + x] + nx * gradX + ny * gradY + noise;
      degraded[row + x] = v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
    }
  }

  return { degraded, angleDeg: Number(angleDeg.toFixed(2)) };
}

function runSelftest() {
  const sheetCount = 20;
  const questionCount = 30;
  const pxPerMm = 5;
  const rng = createRng(20260417);
  const layout = buildOmrLayout({
    questionCount,
    optionsPerQuestion: 4,
    rollDigits: 6,
    setCodes: ["A", "B", "C", "D"],
  });

  let totalQuestions = 0;
  let correctQuestions = 0;
  let totalBubbles = 0;
  let correctBubbles = 0;
  let totalRollDigits = 0;
  let correctRollDigits = 0;
  let correctFullRolls = 0;
  let correctSets = 0;
  let fiducialFailures = 0;

  const confusion = {
    marked_as_marked_wrong: 0,
    marked_as_blank: 0,
    marked_as_multiple: 0,
    blank_as_marked: 0,
    blank_as_multiple: 0,
    multiple_as_marked: 0,
    multiple_as_blank: 0,
  };
  const confusionSamples = [];

  for (let s = 0; s < sheetCount; s += 1) {
    const synth = renderSyntheticSheet(layout, pxPerMm, rng);
    const { degraded, angleDeg } = degradeSheet(synth.gray, synth.width, synth.height, rng);
    const result = readOmrFromGrayscale(degraded, synth.width, synth.height, layout, pxPerMm);

    if (!result.ok) {
      fiducialFailures += 1;
      confusionSamples.push(`Sheet #${s + 1} (rot ${angleDeg}°): ${result.error}`);
      totalQuestions += questionCount;
      totalBubbles += questionCount * 4;
      totalRollDigits += layout.rollRegion.digits;
      continue;
    }

    // Roll number accuracy
    if (result.rollNumber === synth.truthRollNumber) {
      correctFullRolls += 1;
    } else {
      confusionSamples.push(
        `Sheet #${s + 1} roll mismatch: expected ${synth.truthRollNumber}, got ${result.rollNumber}`,
      );
    }
    for (let d = 0; d < synth.truthRollNumber.length; d += 1) {
      totalRollDigits += 1;
      if (result.rollNumber[d] === synth.truthRollNumber[d]) {
        correctRollDigits += 1;
      }
    }

    // Set code accuracy
    if (result.setCode === synth.truthSetCode) {
      correctSets += 1;
    }

    // Question & bubble accuracy
    for (let qIdx = 0; qIdx < synth.truthAnswers.length; qIdx += 1) {
      const truth = synth.truthAnswers[qIdx];
      const pred = result.answers[qIdx];
      totalQuestions += 1;

      const predSet = new Set(pred.marked ? pred.marked.split("") : []);
      for (const opt of layout.config.optionLabels) {
        totalBubbles += 1;
        if (truth.markedSet.has(opt) === predSet.has(opt)) {
          correctBubbles += 1;
        }
      }

      if (pred.status === truth.status && pred.marked === truth.marked) {
        correctQuestions += 1;
      } else {
        const key = `${truth.status}_as_${pred.status}${
          truth.status === "marked" && pred.status === "marked" ? "_wrong" : ""
        }`;
        if (confusion[key] !== undefined) confusion[key] += 1;
        if (confusionSamples.length < 15) {
          confusionSamples.push(
            `Sheet #${s + 1} Q${truth.questionNumber} (rot ${angleDeg}°): expected ${truth.status}(${truth.marked || "-"}), got ${pred.status}(${pred.marked || "-"})`,
          );
        }
      }
    }
  }

  const bubbleAccuracy = (correctBubbles / Math.max(1, totalBubbles)) * 100;
  const questionAccuracy = (correctQuestions / Math.max(1, totalQuestions)) * 100;
  const rollDigitAccuracy = (correctRollDigits / Math.max(1, totalRollDigits)) * 100;
  const fullRollAccuracy = (correctFullRolls / Math.max(1, sheetCount)) * 100;
  const setAccuracy = (correctSets / Math.max(1, sheetCount)) * 100;

  console.log("=== KakshaAI OMR Reader Self-Test Report ===");
  console.log(`Synthetic sheets tested : ${sheetCount} (${questionCount} Qs/sheet, ±5° rot, perspective skew, blur, noise, light fill)`);
  console.log(`Fiducial failures       : ${fiducialFailures}/${sheetCount}`);
  console.log(`Bubble classification   : ${correctBubbles}/${totalBubbles} (${bubbleAccuracy.toFixed(2)}%)`);
  console.log(`Question classification : ${correctQuestions}/${totalQuestions} (${questionAccuracy.toFixed(2)}%)`);
  console.log(`Roll digit decode       : ${correctRollDigits}/${totalRollDigits} (${rollDigitAccuracy.toFixed(2)}%)`);
  console.log(`Full 6-digit roll decode: ${correctFullRolls}/${sheetCount} (${fullRollAccuracy.toFixed(2)}%)`);
  console.log(`Set code decode         : ${correctSets}/${sheetCount} (${setAccuracy.toFixed(2)}%)`);
  console.log("Confusion summary       :", JSON.stringify(confusion));

  if (confusionSamples.length > 0) {
    console.log("Sample confusions:");
    for (const line of confusionSamples) {
      console.log(`  - ${line}`);
    }
  }

  const passed = bubbleAccuracy >= 99 && questionAccuracy >= 99 && rollDigitAccuracy >= 99 && fullRollAccuracy >= 99;
  console.log(`Target (>= 99.00%)      : ${passed ? "PASS" : "FAIL"}`);
  if (!passed) {
    process.exit(1);
  }
}

runSelftest();
