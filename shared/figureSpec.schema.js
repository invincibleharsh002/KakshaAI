/**
 * Shared Zod schemas and deterministic alt-text builder for KakshaAI's figure engine.
 * Imported by both client (/client/src/figures/schema.js) and server
 * (/Server/src/validators/figureSpec.validator.js).
 *
 * Raw SVG is never accepted — only validated { type, params } specs.
 */

export const FIGURE_TYPES = [
  "polynomialGraph",
  "linearPairGraph",
  "similarTriangles",
  "circleTangents",
  "circleSectorSegment",
  "heightsDistances",
  "combinedSolid",
  "frequencyTable",
  "coordinatePlane",
];

function containsRawMarkup(value) {
  if (typeof value === "string") {
    return /<\s*(svg|script|iframe|img|path|object)\b/i.test(value);
  }
  if (Array.isArray(value)) {
    return value.some(containsRawMarkup);
  }
  if (value && typeof value === "object") {
    return Object.values(value).some(containsRawMarkup);
  }
  return false;
}

export function createFigureSpecSchemas(z) {
  const letterLabel = z
    .string()
    .trim()
    .regex(/^[A-Za-z][A-Za-z0-9']{0,3}$/, "Label must be a short letter identifier.");

  const shortDimension = z.string().trim().min(1).max(16);

  const polynomialGraphParamsSchema = z
    .object({
      roots: z.array(z.number().min(-6).max(6)).max(4).default([]),
      leadingSign: z.union([z.literal(1), z.literal(-1)]).default(1),
      touchRoots: z.array(z.number().min(-6).max(6)).max(3).default([]),
    })
    .strict()
    .refine((d) => d.roots.length + d.touchRoots.length >= 1, {
      message: "polynomialGraph requires at least one root or touchRoot.",
    });

  const linearEqSchema = z
    .object({
      a: z.number().finite(),
      b: z.number().finite(),
      c: z.number().finite(),
    })
    .strict()
    .refine((eq) => eq.a !== 0 || eq.b !== 0, {
      message: "Linear equation requires at least one non-zero coefficient (a or b).",
    });

  const linearPairGraphParamsSchema = z
    .object({
      eq1: linearEqSchema,
      eq2: linearEqSchema,
      intersectionLabel: letterLabel.optional().default("P"),
    })
    .strict();

  const similarTrianglesParamsSchema = z
    .object({
      variant: z.enum(["bowtie", "nested", "parallelLine"]),
      labels: z.array(letterLabel).min(5).max(6),
      sideLabels: z.record(z.string(), shortDimension).optional().default({}),
    })
    .strict();

  const circleTangentsParamsSchema = z
    .object({
      angleAOB: z.number().min(30).max(160).optional(),
      labels: z
        .object({
          center: letterLabel.default("O"),
          external: letterLabel.default("P"),
          tangent1: letterLabel.default("A"),
          tangent2: letterLabel.default("B"),
        })
        .strict()
        .default({ center: "O", external: "P", tangent1: "A", tangent2: "B" }),
      showCentre: z.boolean().default(true),
      showChord: z.boolean().optional().default(false),
    })
    .strict();

  const circleSectorSegmentParamsSchema = z
    .object({
      radius: z.number().positive().max(1000).default(7),
      angle: z.number().min(15).max(345).default(60),
      shade: z.enum(["sector", "segment", "major"]).default("sector"),
      labels: z
        .object({
          center: letterLabel.default("O"),
          p1: letterLabel.default("A"),
          p2: letterLabel.default("B"),
        })
        .strict()
        .optional()
        .default({ center: "O", p1: "A", p2: "B" }),
    })
    .strict();

  const heightsDistancesParamsSchema = z
    .object({
      angle: z.number().min(15).max(80),
      secondAngle: z.number().min(15).max(80).optional(),
      kind: z.enum(["elevation", "depression"]).default("elevation"),
      structure: z.enum(["tower", "building", "lampPost"]).optional().default("tower"),
      labels: z.array(letterLabel).min(3).max(4).optional().default(["A", "B", "C"]),
      knownSides: z
        .object({
          height: shortDimension.optional(),
          base: shortDimension.optional(),
          step: shortDimension.optional(),
          hypotenuse: shortDimension.optional(),
        })
        .strict()
        .optional()
        .default({}),
    })
    .strict();

  const combinedSolidParamsSchema = z
    .object({
      kind: z.enum(["coneHemisphere", "cylinderHemisphere", "cubeCuboid"]),
      dimensions: z
        .object({
          radius: shortDimension.optional(),
          height: shortDimension.optional(),
          coneHeight: shortDimension.optional(),
          length: shortDimension.optional(),
          breadth: shortDimension.optional(),
          side: shortDimension.optional(),
        })
        .strict()
        .optional()
        .default({}),
    })
    .strict();

  const frequencyTableParamsSchema = z
    .object({
      headers: z.array(z.string().trim().min(1).max(60)).min(2).max(12),
      rows: z
        .array(z.array(z.union([z.string().trim().max(60), z.number()])).min(2).max(12))
        .min(1)
        .max(20),
      caption: z.string().trim().max(120).optional(),
    })
    .strict();

  const coordinatePlaneParamsSchema = z
    .object({
      points: z
        .array(
          z
            .object({
              label: letterLabel,
              x: z.number().min(-10).max(10),
              y: z.number().min(-10).max(10),
            })
            .strict(),
        )
        .min(1)
        .max(12),
      segments: z.array(z.tuple([letterLabel, letterLabel])).max(15).optional().default([]),
    })
    .strict();

  const paramsSchemaByType = {
    polynomialGraph: polynomialGraphParamsSchema,
    linearPairGraph: linearPairGraphParamsSchema,
    similarTriangles: similarTrianglesParamsSchema,
    circleTangents: circleTangentsParamsSchema,
    circleSectorSegment: circleSectorSegmentParamsSchema,
    heightsDistances: heightsDistancesParamsSchema,
    combinedSolid: combinedSolidParamsSchema,
    frequencyTable: frequencyTableParamsSchema,
    coordinatePlane: coordinatePlaneParamsSchema,
  };

  const figureSpecSchema = z
    .discriminatedUnion("type", [
      z.object({ type: z.literal("polynomialGraph"), params: polynomialGraphParamsSchema }).strict(),
      z.object({ type: z.literal("linearPairGraph"), params: linearPairGraphParamsSchema }).strict(),
      z.object({ type: z.literal("similarTriangles"), params: similarTrianglesParamsSchema }).strict(),
      z.object({ type: z.literal("circleTangents"), params: circleTangentsParamsSchema }).strict(),
      z.object({ type: z.literal("circleSectorSegment"), params: circleSectorSegmentParamsSchema }).strict(),
      z.object({ type: z.literal("heightsDistances"), params: heightsDistancesParamsSchema }).strict(),
      z.object({ type: z.literal("combinedSolid"), params: combinedSolidParamsSchema }).strict(),
      z.object({ type: z.literal("frequencyTable"), params: frequencyTableParamsSchema }).strict(),
      z.object({ type: z.literal("coordinatePlane"), params: coordinatePlaneParamsSchema }).strict(),
    ])
    .refine((spec) => !containsRawMarkup(spec), {
      message: "Raw SVG or HTML markup is forbidden inside figureSpec.",
    });

  return {
    paramsSchemaByType,
    figureSpecSchema,
  };
}

/**
 * Deterministically builds descriptive alt text from a figure's type and validated params.
 */
export function buildFigureAltText(type, params = {}) {
  switch (type) {
    case "polynomialGraph": {
      const roots = (params.roots || []).join(", ");
      const touch = (params.touchRoots || []).join(", ");
      const sign = params.leadingSign === -1 ? "negative" : "positive";
      return `Polynomial curve with ${sign} leading coefficient${roots ? ` crossing x-axis at ${roots}` : ""}${touch ? ` and touching x-axis at ${touch}` : ""}.`;
    }
    case "linearPairGraph": {
      const e1 = params.eq1 || {};
      const e2 = params.eq2 || {};
      return `Graph of two linear equations (${e1.a}x + ${e1.b}y = ${e1.c} and ${e2.a}x + ${e2.b}y = ${e2.c}) on labelled axes with intersection point ${params.intersectionLabel || "P"}.`;
    }
    case "similarTriangles": {
      const labels = (params.labels || []).join(", ");
      return `Similar triangles (${params.variant}) diagram with vertices ${labels}.`;
    }
    case "circleTangents": {
      const l = params.labels || { center: "O", external: "P", tangent1: "A", tangent2: "B" };
      return `Circle${params.showCentre ? ` with centre ${l.center}` : ""} and tangents ${l.external}${l.tangent1}, ${l.external}${l.tangent2}${params.angleAOB ? ` with central angle ${params.angleAOB} degrees` : ""}${params.showChord ? ` and chord ${l.tangent1}${l.tangent2}` : ""}.`;
    }
    case "circleSectorSegment":
      return `Circle of radius ${params.radius} with central angle ${params.angle} degrees and shaded ${params.shade}.`;
    case "heightsDistances": {
      const angles = params.secondAngle
        ? `${params.angle}° and ${params.secondAngle}°`
        : `${params.angle}°`;
      return `Heights and distances diagram showing a ${params.structure || "tower"} with angle of ${params.kind} ${angles} and labelled vertices ${(params.labels || []).join(", ")}.`;
    }
    case "combinedSolid":
      return `Combined solid diagram (${params.kind}) with labelled dimensions ${Object.entries(params.dimensions || {}).map(([k, v]) => `${k}=${v}`).join(", ") || "shown"}.`;
    case "frequencyTable":
      return `Frequency distribution table with columns ${(params.headers || []).join(", ")} and ${(params.rows || []).length} data row(s).`;
    case "coordinatePlane": {
      const pts = (params.points || []).map((p) => `${p.label}(${p.x}, ${p.y})`).join(", ");
      return `Coordinate plane plotting points ${pts}${(params.segments || []).length ? ` with ${params.segments.length} segment(s)` : ""}.`;
    }
    default:
      return "Figure unavailable.";
  }
}
