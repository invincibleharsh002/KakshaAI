import assert from "node:assert/strict";
import test from "node:test";
import {
  buildFigureAltText,
  figureSpecSchema,
} from "../../src/validators/figureSpec.validator.js";
import { validateQuestionQuality } from "../../src/validators/questionQuality.validator.js";

test("shared figureSpecSchema validates all 9 deterministic figure types and builds alt text", () => {
  const validSpecs = [
    { type: "polynomialGraph", params: { roots: [-2, 1], leadingSign: 1, touchRoots: [0] } },
    { type: "linearPairGraph", params: { eq1: { a: 1, b: 1, c: 4 }, eq2: { a: 1, b: -1, c: 2 } } },
    { type: "similarTriangles", params: { variant: "bowtie", labels: ["A", "B", "O", "C", "D"], sideLabels: {} } },
    { type: "circleTangents", params: { angleAOB: 110, labels: { center: "O", external: "P", tangent1: "A", tangent2: "B" }, showCentre: true, showChord: true } },
    { type: "circleSectorSegment", params: { radius: 7, angle: 60, shade: "segment" } },
    { type: "heightsDistances", params: { angle: 30, secondAngle: 60, kind: "elevation", labels: ["A", "B", "C", "D"], knownSides: { height: "h", step: "40 m" } } },
    { type: "combinedSolid", params: { kind: "coneHemisphere", dimensions: { radius: "r", coneHeight: "h" } } },
    { type: "frequencyTable", params: { headers: ["Class", "0-10", "10-20"], rows: [["f", 5, 8]] } },
    { type: "coordinatePlane", params: { points: [{ label: "A", x: 1, y: 2 }, { label: "B", x: -2, y: 3 }], segments: [["A", "B"]] } },
  ];

  for (const spec of validSpecs) {
    const parsed = figureSpecSchema.safeParse(spec);
    assert.equal(parsed.success, true, `Expected ${spec.type} to pass schema`);
    const alt = buildFigureAltText(parsed.data.type, parsed.data.params);
    assert.ok(alt.length > 10, `Expected non-empty alt text for ${spec.type}`);
  }
});

test("figureSpecSchema rejects raw SVG markup and unknown figure types", () => {
  const rawSvg = figureSpecSchema.safeParse({
    type: "frequencyTable",
    params: { headers: ["<svg>bad</svg>", "f"], rows: [["0-10", 5]] },
  });
  assert.equal(rawSvg.success, false);

  const unknown = figureSpecSchema.safeParse({
    type: "rawSvgDiagram",
    params: { svg: "<svg></svg>" },
  });
  assert.equal(unknown.success, false);
});

test('validateQuestionQuality requires figureSpec when stem or caseStudy mentions "in the given figure" or "as shown"', () => {
  const missingOnStem = validateQuestionQuality({
    type: "vsa",
    stem: "In the given figure, DE is parallel to BC. Find EC.",
    answerKey: "4 cm",
  });
  assert.equal(missingOnStem.valid, false);
  assert.ok(missingOnStem.errors.some((e) => e.includes("figureSpec is missing")));

  const presentOnStem = validateQuestionQuality({
    type: "vsa",
    stem: "In the given figure, DE is parallel to BC. Find EC.",
    answerKey: "4 cm",
    figureSpec: {
      type: "similarTriangles",
      params: { variant: "parallelLine", labels: ["A", "B", "C", "D", "E"], sideLabels: {} },
    },
  });
  assert.equal(presentOnStem.valid, true);

  const missingOnCase = validateQuestionQuality({
    type: "case",
    caseStudy: {
      passage: "A decorative solid is formed by mounting a cone on a hemisphere as shown.",
      subParts: [
        { label: "i", text: "Find radius.", marks: 1, answerKey: "3 cm" },
        { label: "ii", text: "Find slant height.", marks: 1, answerKey: "5 cm" },
        { label: "iii", text: "Find total volume.", marks: 2, answerKey: "36pi" },
      ],
    },
  });
  assert.equal(missingOnCase.valid, false);
  assert.ok(missingOnCase.errors.some((e) => e.includes("figureSpec is missing")));
});
