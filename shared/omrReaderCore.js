/**
 * Pure-JS, deterministic OMR computer-vision pipeline shared between:
 *  - Browser OMR Reader (with OpenCV.js acceleration when loaded)
 *  - Node.js `npm run omr:selftest` benchmark
 *
 * Pipeline:
 *   grayscale -> 3x3 Gaussian blur -> adaptive integral-image threshold ->
 *   4 corner fiducial detection -> 4-point projective homography warp ->
 *   per-bubble circular fill ratio relative to sheet median ->
 *   marked / blank / multiple classification -> roll number & set code decode.
 */

export function rgbaToGrayscale(rgba, width, height) {
  const gray = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < gray.length; i += 1, p += 4) {
    gray[i] = Math.round(0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2]);
  }
  return gray;
}

export function gaussianBlur3x3(gray, width, height) {
  const out = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    const ym1 = y > 0 ? y - 1 : 0;
    const yp1 = y < height - 1 ? y + 1 : height - 1;
    for (let x = 0; x < width; x += 1) {
      const xm1 = x > 0 ? x - 1 : 0;
      const xp1 = x < width - 1 ? x + 1 : width - 1;
      const sum =
        gray[ym1 * width + xm1] +
        2 * gray[ym1 * width + x] +
        gray[ym1 * width + xp1] +
        2 * gray[y * width + xm1] +
        4 * gray[y * width + x] +
        2 * gray[y * width + xp1] +
        gray[yp1 * width + xm1] +
        2 * gray[yp1 * width + x] +
        gray[yp1 * width + xp1];
      out[y * width + x] = (sum + 8) >> 4;
    }
  }
  return out;
}

/**
 * Adaptive mean thresholding using a summed-area table (integral image).
 * Returns binary Uint8Array where 1 = dark/ink, 0 = background.
 */
export function adaptiveThreshold(gray, width, height, radius = 21, offsetC = 14) {
  const stride = width + 1;
  const integral = new Float64Array(stride * (height + 1));

  for (let y = 1; y <= height; y += 1) {
    let rowSum = 0;
    const grayRow = (y - 1) * width;
    const intRow = y * stride;
    const prevRow = (y - 1) * stride;
    for (let x = 1; x <= width; x += 1) {
      rowSum += gray[grayRow + (x - 1)];
      integral[intRow + x] = integral[prevRow + x] + rowSum;
    }
  }

  const bin = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(height - 1, y + radius);
    for (let x = 0; x < width; x += 1) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(width - 1, x + radius);
      const area = (x1 - x0 + 1) * (y1 - y0 + 1);
      const sum =
        integral[(y1 + 1) * stride + (x1 + 1)] -
        integral[y0 * stride + (x1 + 1)] -
        integral[(y1 + 1) * stride + x0] +
        integral[y0 * stride + x0];
      const localMean = sum / area;
      const val = gray[y * width + x];
      bin[y * width + x] = val < localMean - offsetC || val < 95 ? 1 : 0;
    }
  }
  return bin;
}

function findBestFiducialInRegion(bin, width, height, rx0, ry0, rx1, ry1, targetCornerX, targetCornerY, expectedSidePx) {
  const rw = rx1 - rx0;
  const rh = ry1 - ry0;
  const visited = new Uint8Array(rw * rh);
  const expectedArea = expectedSidePx * expectedSidePx;
  const minArea = Math.max(25, expectedArea * 0.22);
  const maxArea = expectedArea * 3.5;

  let best = null;
  const queueX = new Int32Array(rw * rh);
  const queueY = new Int32Array(rw * rh);

  for (let ly = 0; ly < rh; ly += 1) {
    for (let lx = 0; lx < rw; lx += 1) {
      const lIdx = ly * rw + lx;
      if (visited[lIdx] || bin[(ry0 + ly) * width + (rx0 + lx)] === 0) continue;

      let head = 0;
      let tail = 0;
      queueX[tail] = lx;
      queueY[tail] = ly;
      tail += 1;
      visited[lIdx] = 1;

      let count = 0;
      let sumX = 0;
      let sumY = 0;
      let minX = lx;
      let maxX = lx;
      let minY = ly;
      let maxY = ly;

      while (head < tail) {
        const cx = queueX[head];
        const cy = queueY[head];
        head += 1;
        count += 1;
        sumX += cx;
        sumY += cy;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;

        const neighbors = [
          [cx - 1, cy],
          [cx + 1, cy],
          [cx, cy - 1],
          [cx, cy + 1],
        ];
        for (const [nx, ny] of neighbors) {
          if (nx < 0 || nx >= rw || ny < 0 || ny >= rh) continue;
          const nIdx = ny * rw + nx;
          if (visited[nIdx]) continue;
          if (bin[(ry0 + ny) * width + (rx0 + nx)] === 1) {
            visited[nIdx] = 1;
            queueX[tail] = nx;
            queueY[tail] = ny;
            tail += 1;
          }
        }
      }

      if (count < minArea || count > maxArea) continue;
      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      const aspect = bw / bh;
      if (aspect < 0.6 || aspect > 1.65) continue;

      const solidity = count / (bw * bh);
      if (solidity < 0.62) continue;

      const centroidX = rx0 + sumX / count;
      const centroidY = ry0 + sumY / count;
      const cornerDist = Math.hypot(centroidX - targetCornerX, centroidY - targetCornerY);
      const areaRatio = Math.min(count / expectedArea, expectedArea / count);
      const score = solidity * 2 + areaRatio - cornerDist / Math.max(width, height);

      if (!best || score > best.score) {
        best = { cx: centroidX, cy: centroidY, area: count, solidity, score };
      }
    }
  }

  return best;
}

/**
 * Finds the 4 solid 10mm corner fiducial squares in the binary image.
 */
export function detectCornerFiducials(bin, width, height) {
  const expectedSidePx = (10 / 210) * width;
  const qW = Math.round(width * 0.28);
  const qH = Math.round(height * 0.24);

  const tl = findBestFiducialInRegion(bin, width, height, 0, 0, qW, qH, 0, 0, expectedSidePx);
  const tr = findBestFiducialInRegion(bin, width, height, width - qW, 0, width, qH, width, 0, expectedSidePx);
  const bl = findBestFiducialInRegion(bin, width, height, 0, height - qH, qW, height, 0, height, expectedSidePx);
  const br = findBestFiducialInRegion(bin, width, height, width - qW, height - qH, width, height, width, height, expectedSidePx);

  if (!tl || !tr || !bl || !br) {
    return null;
  }
  return { topLeft: tl, topRight: tr, bottomLeft: bl, bottomRight: br };
}

/**
 * Solves 3x3 homography H mapping 4 destination points -> 4 source points via Gaussian elimination.
 */
export function computeHomography(dstPts, srcPts) {
  const A = [];
  const B = [];
  for (let i = 0; i < 4; i += 1) {
    const [x, y] = dstPts[i];
    const [u, v] = srcPts[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    B.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    B.push(v);
  }

  const n = 8;
  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    for (let row = col + 1; row < n; row += 1) {
      if (Math.abs(A[row][col]) > Math.abs(A[pivot][col])) pivot = row;
    }
    [A[col], A[pivot]] = [A[pivot], A[col]];
    [B[col], B[pivot]] = [B[pivot], B[col]];

    const diag = A[col][col] || 1e-12;
    for (let j = col; j < n; j += 1) A[col][j] /= diag;
    B[col] /= diag;

    for (let row = 0; row < n; row += 1) {
      if (row === col) continue;
      const factor = A[row][col];
      for (let j = col; j < n; j += 1) A[row][j] -= factor * A[col][j];
      B[row] -= factor * B[col];
    }
  }

  return [B[0], B[1], B[2], B[3], B[4], B[5], B[6], B[7], 1];
}

export function warpPerspectiveGray(srcGray, srcW, srcH, dstW, dstH, H) {
  const dst = new Uint8Array(dstW * dstH);
  for (let y = 0; y < dstH; y += 1) {
    for (let x = 0; x < dstW; x += 1) {
      const denom = H[6] * x + H[7] * y + H[8];
      const sx = (H[0] * x + H[1] * y + H[2]) / denom;
      const sy = (H[3] * x + H[4] * y + H[5]) / denom;

      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      if (x0 < 0 || y0 < 0 || x0 >= srcW - 1 || y0 >= srcH - 1) {
        dst[y * dstW + x] = 255;
        continue;
      }
      const dx = sx - x0;
      const dy = sy - y0;
      const i00 = srcGray[y0 * srcW + x0];
      const i10 = srcGray[y0 * srcW + (x0 + 1)];
      const i01 = srcGray[(y0 + 1) * srcW + x0];
      const i11 = srcGray[(y0 + 1) * srcW + (x0 + 1)];
      const val =
        (1 - dx) * (1 - dy) * i00 +
        dx * (1 - dy) * i10 +
        (1 - dx) * dy * i01 +
        dx * dy * i11;
      dst[y * dstW + x] = Math.round(val);
    }
  }
  return dst;
}

function sampleBubbleDarkRatio(bin, width, height, cxPx, cyPx, rPx) {
  // Sample inside 0.76 * r to avoid the printed circular outline ring
  const innerR = Math.max(2, rPx * 0.76);
  const r2 = innerR * innerR;
  const xMin = Math.max(0, Math.floor(cxPx - innerR));
  const xMax = Math.min(width - 1, Math.ceil(cxPx + innerR));
  const yMin = Math.max(0, Math.floor(cyPx - innerR));
  const yMax = Math.min(height - 1, Math.ceil(cyPx + innerR));

  let dark = 0;
  let total = 0;
  for (let y = yMin; y <= yMax; y += 1) {
    const dy = y - cyPx;
    for (let x = xMin; x <= xMax; x += 1) {
      const dx = x - cxPx;
      if (dx * dx + dy * dy <= r2) {
        total += 1;
        if (bin[y * width + x] === 1) dark += 1;
      }
    }
  }
  return total > 0 ? dark / total : 0;
}

function median(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

/**
 * Classifies all roll-number, set-code, and answer bubbles on a perspective-corrected A4 grayscale image.
 */
export function evaluateWarpedOmrGray(warpedGray, dstW, dstH, layout) {
  const pxPerMm = dstW / layout.page.widthMm;
  const blurred = gaussianBlur3x3(warpedGray, dstW, dstH);
  const bin = adaptiveThreshold(blurred, dstW, dstH, Math.max(15, Math.round(pxPerMm * 4)), 14);

  // 1. Sample all answer bubbles first to establish the sheet's own median blank baseline
  const allAnswerRatios = [];
  const answerSamples = layout.answerRegion.questions.map((q) => {
    const bubbles = q.bubbles.map((b) => {
      const ratio = sampleBubbleDarkRatio(bin, dstW, dstH, b.cx * pxPerMm, b.cy * pxPerMm, b.r * pxPerMm);
      allAnswerRatios.push(ratio);
      return { key: b.key, cx: b.cx, cy: b.cy, r: b.r, ratio: Number(ratio.toFixed(4)) };
    });
    return { questionNumber: q.questionNumber, bubbles };
  });

  const sheetMedian = median(allAnswerRatios);
  const markThreshold = Math.min(0.55, Math.max(0.24, sheetMedian + 0.19));

  const flags = [];
  const answers = answerSamples.map((q) => {
    const sorted = [...q.bubbles].sort((a, b) => b.ratio - a.ratio);
    const markedBubbles = q.bubbles.filter((b) => b.ratio >= markThreshold);

    let status = "blank";
    let marked = "";
    let confidence = 1;
    let flagged = false;

    if (markedBubbles.length === 1) {
      status = "marked";
      marked = markedBubbles[0].key;
      const gap = sorted[0].ratio - (sorted[1]?.ratio || 0);
      confidence = Math.min(1, Math.max(0, gap / Math.max(0.22, sorted[0].ratio)));
      if (confidence < 0.32) {
        flagged = true;
        flags.push(`Q${q.questionNumber}: low-confidence`);
      }
    } else if (markedBubbles.length > 1) {
      status = "multiple";
      marked = markedBubbles.map((b) => b.key).join("");
      confidence = 0.2;
      flagged = true;
      flags.push(`Q${q.questionNumber}: multiple marks (${marked})`);
    } else {
      status = "blank";
      marked = "";
      confidence = Math.min(1, Math.max(0, (markThreshold - sorted[0].ratio) / markThreshold));
      flagged = true;
      flags.push(`Q${q.questionNumber}: blank`);
    }

    return {
      questionNumber: q.questionNumber,
      marked,
      status,
      confidence: Number(confidence.toFixed(3)),
      flagged,
      bubbles: q.bubbles,
    };
  });

  // 2. Decode Roll Number (digits 0..9 per column)
  const rollRatiosAll = [];
  const rollCols = layout.rollRegion.columns.map((col) => {
    const bubbles = col.bubbles.map((b) => {
      const ratio = sampleBubbleDarkRatio(bin, dstW, dstH, b.cx * pxPerMm, b.cy * pxPerMm, b.r * pxPerMm);
      rollRatiosAll.push(ratio);
      return { digit: b.digit, cx: b.cx, cy: b.cy, r: b.r, ratio: Number(ratio.toFixed(4)) };
    });
    return { columnIndex: col.columnIndex, bubbles };
  });

  const rollMedian = median(rollRatiosAll);
  const rollThreshold = Math.min(0.55, Math.max(0.24, rollMedian + 0.19));
  let rollUnreadable = false;
  const rollDigitsDecoded = rollCols.map((col) => {
    const marked = col.bubbles.filter((b) => b.ratio >= rollThreshold);
    if (marked.length === 1) return String(marked[0].digit);
    rollUnreadable = true;
    return "?";
  });
  const rollNumber = rollDigitsDecoded.join("");
  if (rollUnreadable) flags.push(`unreadable roll number (${rollNumber})`);

  // 3. Decode Set Code
  const setBubbles = layout.setRegion.bubbles.map((b) => ({
    code: b.code,
    cx: b.cx,
    cy: b.cy,
    r: b.r,
    ratio: Number(sampleBubbleDarkRatio(bin, dstW, dstH, b.cx * pxPerMm, b.cy * pxPerMm, b.r * pxPerMm).toFixed(4)),
  }));
  const markedSets = setBubbles.filter((b) => b.ratio >= markThreshold);
  const setCode = markedSets.length === 1 ? markedSets[0].code : "";

  return {
    rollNumber,
    rollUnreadable,
    setCode,
    sheetMedian: Number(sheetMedian.toFixed(4)),
    markThreshold: Number(markThreshold.toFixed(4)),
    answers,
    rollCols,
    setBubbles,
    flags,
  };
}

/**
 * Full end-to-end OMR reader from raw grayscale image -> perspective warp -> decoded answers.
 */
export function readOmrFromGrayscale(gray, width, height, layout, pxPerMm = 5) {
  const blurred = gaussianBlur3x3(gray, width, height);
  const bin = adaptiveThreshold(blurred, width, height, Math.max(15, Math.round(Math.min(width, height) * 0.024)), 14);
  const fiducials = detectCornerFiducials(bin, width, height);

  if (!fiducials) {
    return {
      ok: false,
      error: "Could not locate all 4 corner fiducial markers.",
      flags: ["fiducials_not_found"],
      answers: [],
    };
  }

  const dstW = Math.round(layout.page.widthMm * pxPerMm);
  const dstH = Math.round(layout.page.heightMm * pxPerMm);

  const dstPts = [
    [layout.fiducials.topLeft.cx * pxPerMm, layout.fiducials.topLeft.cy * pxPerMm],
    [layout.fiducials.topRight.cx * pxPerMm, layout.fiducials.topRight.cy * pxPerMm],
    [layout.fiducials.bottomRight.cx * pxPerMm, layout.fiducials.bottomRight.cy * pxPerMm],
    [layout.fiducials.bottomLeft.cx * pxPerMm, layout.fiducials.bottomLeft.cy * pxPerMm],
  ];
  const srcPts = [
    [fiducials.topLeft.cx, fiducials.topLeft.cy],
    [fiducials.topRight.cx, fiducials.topRight.cy],
    [fiducials.bottomRight.cx, fiducials.bottomRight.cy],
    [fiducials.bottomLeft.cx, fiducials.bottomLeft.cy],
  ];

  const H = computeHomography(dstPts, srcPts);
  const warpedGray = warpPerspectiveGray(gray, width, height, dstW, dstH, H);
  const decoded = evaluateWarpedOmrGray(warpedGray, dstW, dstH, layout);

  return {
    ok: true,
    fiducials,
    warpedWidth: dstW,
    warpedHeight: dstH,
    warpedGray,
    ...decoded,
  };
}
