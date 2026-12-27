/**
 * Rationalized CBSE Class X Mathematics (14 active chapters, 2023-2027).
 * Note: Legacy NCERT PDF filenames jemh112..jemh115 correspond to rationalized chapters 11..14
 * because former Chapter 11 (Constructions, jemh111.pdf) was removed by CBSE.
 */
export const CLASS_10_MATHS_CHAPTERS = [
  { number: 1, title: "Real Numbers", sourceFile: "jemh101.pdf" },
  { number: 2, title: "Polynomials", sourceFile: "jemh102.pdf" },
  { number: 3, title: "Pair of Linear Equations in Two Variables", sourceFile: "jemh103.pdf" },
  { number: 4, title: "Quadratic Equations", sourceFile: "jemh104.pdf" },
  { number: 5, title: "Arithmetic Progressions", sourceFile: "jemh105.pdf" },
  { number: 6, title: "Triangles", sourceFile: "jemh106.pdf" },
  { number: 7, title: "Coordinate Geometry", sourceFile: "jemh107.pdf" },
  { number: 8, title: "Introduction to Trigonometry", sourceFile: "jemh108.pdf" },
  { number: 9, title: "Some Applications of Trigonometry", sourceFile: "jemh109.pdf" },
  { number: 10, title: "Circles", sourceFile: "jemh110.pdf" },
  { number: 11, title: "Areas Related to Circles", sourceFile: "jemh112.pdf", legacyNumber: 12 },
  { number: 12, title: "Surface Areas and Volumes", sourceFile: "jemh113.pdf", legacyNumber: 13 },
  { number: 13, title: "Statistics", sourceFile: "jemh114.pdf", legacyNumber: 14 },
  { number: 14, title: "Probability", sourceFile: "jemh115.pdf", legacyNumber: 15 },
];

export const NCERT_SUPPLEMENTARY_FILES = new Map([
  [
    "jemh111.pdf",
    {
      chapterTitle: "Constructions (Rationalized — Excluded from CBSE Syllabus)",
      sourceType: "course-resource",
    },
  ],
  [
    "jemh1ps.pdf",
    {
      chapterTitle: "NCERT Class 10 Maths — Prelims & Contents",
      sourceType: "course-resource",
    },
  ],
  [
    "jemh1a1.pdf",
    {
      chapterTitle: "NCERT Appendix 1 — Proofs in Mathematics",
      sourceType: "course-resource",
    },
  ],
  [
    "jemh1a2.pdf",
    {
      chapterTitle: "NCERT Appendix 2 — Mathematical Modelling",
      sourceType: "course-resource",
    },
  ],
  [
    "jemh1an.pdf",
    {
      chapterTitle: "NCERT Class 10 Maths — Textbook Answers",
      sourceType: "course-resource",
    },
  ],
]);

export const COMPETENCY_TAGS = [
  "Conceptual Understanding",
  "Procedural Fluency",
  "Problem Solving",
  "Reasoning & Proof",
  "Real-World Application",
];

const CHAPTER_BY_FILE = new Map(
  CLASS_10_MATHS_CHAPTERS.map((ch) => [ch.sourceFile, ch]),
);

const CHAPTER_BY_NUMBER = new Map(
  CLASS_10_MATHS_CHAPTERS.map((ch) => [ch.number, ch]),
);

export function inferCorpusMetadata(relativePath) {
  const normalized = relativePath.replaceAll("\\", "/");
  const fileName = normalized.split("/").pop() || normalized;
  const lowerPath = normalized.toLowerCase();

  if (normalized.startsWith("Competency-based/")) {
    return {
      board: "CBSE",
      classLevel: "Class 10",
      subject: "Mathematics",
      chapterNumber: null,
      chapterTitle: "Competency-Based Practice Questions",
      sourceFile: fileName,
      relativePath: normalized,
      sourceType: "competency-bank",
    };
  }

  const chapterMatch = CHAPTER_BY_FILE.get(fileName);
  if (chapterMatch) {
    return {
      board: "CBSE",
      classLevel: "Class 10",
      subject: "Mathematics",
      chapterNumber: chapterMatch.number,
      chapterTitle: chapterMatch.title,
      sourceFile: fileName,
      relativePath: normalized,
      sourceType: "ncert-chapter",
    };
  }

  const supplementaryMatch = NCERT_SUPPLEMENTARY_FILES.get(fileName.toLowerCase());
  if (supplementaryMatch) {
    return {
      board: "CBSE",
      classLevel: "Class 10",
      subject: "Mathematics",
      chapterNumber: null,
      chapterTitle: supplementaryMatch.chapterTitle,
      sourceFile: fileName,
      relativePath: normalized,
      sourceType: supplementaryMatch.sourceType,
    };
  }

  if (lowerPath.includes("class-10-maths-material/")) {
    if (/ganita[\s_-]*manjari/i.test(normalized)) {
      const isSolutions = /solution/i.test(normalized);
      return {
        board: "CBSE",
        classLevel: "Class 10",
        subject: "Mathematics",
        chapterNumber: null,
        chapterTitle: isSolutions
          ? "Class X — Ganita Manjari Part I (Solutions)"
          : "Class X — Ganita Manjari Part I (New Textbook)",
        sourceFile: fileName,
        relativePath: normalized,
        sourceType: isSolutions ? "teacher-resource" : "course-resource",
      };
    }

    if (/competency|cfpq/i.test(normalized)) {
      return {
        board: "CBSE",
        classLevel: "Class 10",
        subject: "Mathematics",
        chapterNumber: null,
        chapterTitle: "Competency-Based Practice Questions",
        sourceFile: fileName,
        relativePath: normalized,
        sourceType: "competency-bank",
      };
    }

    if (/question bank/i.test(normalized)) {
      return {
        board: "CBSE",
        classLevel: "Class 10",
        subject: "Mathematics",
        chapterNumber: null,
        chapterTitle: "Mathematics Question Bank",
        sourceFile: fileName,
        relativePath: normalized,
        sourceType: "question-bank",
      };
    }

    if (/question papers|previous year|pqms|sample papers/i.test(normalized)) {
      return {
        board: "CBSE",
        classLevel: "Class 10",
        subject: "Mathematics",
        chapterNumber: null,
        chapterTitle: /basic/i.test(normalized) ? "Mathematics Basic - Board Papers" : "Mathematics Standard - Board Papers",
        sourceFile: fileName,
        relativePath: normalized,
        sourceType: "board-paper",
      };
    }

    if (/course structure|paper design/i.test(normalized)) {
      return {
        board: "CBSE",
        classLevel: "Class 10",
        subject: "Mathematics",
        chapterNumber: null,
        chapterTitle: "Question Paper Design & Course Structure",
        sourceFile: fileName,
        relativePath: normalized,
        sourceType: "course-resource",
      };
    }

    if (/learning[\s_-]*outcomes|teacher[\s_-]*resource/i.test(normalized)) {
      return {
        board: "CBSE",
        classLevel: "Class 10",
        subject: "Mathematics",
        chapterNumber: null,
        chapterTitle: /learning[\s_-]*outcomes/i.test(normalized)
          ? "Secondary Stage Learning Outcomes"
          : "Secondary Mathematics Teacher Resource",
        sourceFile: fileName,
        relativePath: normalized,
        sourceType: "teacher-resource",
      };
    }
  }

  return {
    board: "CBSE",
    classLevel: "Class 10",
    subject: "Mathematics",
    chapterNumber: null,
    chapterTitle: fileName.replace(/\.pdf$/i, ""),
    sourceFile: fileName,
    relativePath: normalized,
    sourceType: "ncert-chapter",
  };
}

export const SEED_MATHS_TOPICS_BY_CHAPTER = {
  1: [
    {
      topic: "Euclid's Division Lemma & Algorithm",
      learningOutcome: "Compute HCF of positive integers using Euclid's division algorithm and interpret properties of remainders.",
      competencyTag: "Procedural Fluency",
      weightage: 25,
    },
    {
      topic: "Fundamental Theorem of Arithmetic",
      learningOutcome: "Express composite numbers as products of primes and apply prime factorization to HCF and LCM problems.",
      competencyTag: "Conceptual Understanding",
      weightage: 35,
    },
    {
      topic: "Irrationality Proofs",
      learningOutcome: "Prove irrationality of numbers such as sqrt(2), sqrt(3), and algebraic combinations using proof by contradiction.",
      competencyTag: "Reasoning & Proof",
      weightage: 25,
    },
    {
      topic: "Decimal Expansions of Rational Numbers",
      learningOutcome: "Determine terminating vs. non-terminating repeating decimals from prime factors of the denominator.",
      competencyTag: "Conceptual Understanding",
      weightage: 15,
    },
  ],
  2: [
    {
      topic: "Geometrical Meaning of Zeroes",
      learningOutcome: "Identify the number and values of zeroes of a polynomial from its graph y = p(x).",
      competencyTag: "Conceptual Understanding",
      weightage: 30,
    },
    {
      topic: "Zeroes and Coefficients Relationship",
      learningOutcome: "Verify and apply sum and product relationships between zeroes and coefficients of quadratic and cubic polynomials.",
      competencyTag: "Problem Solving",
      weightage: 45,
    },
    {
      topic: "Division Algorithm for Polynomials",
      learningOutcome: "Divide a polynomial by another polynomial and find remaining zeroes given known zeroes.",
      competencyTag: "Procedural Fluency",
      weightage: 25,
    },
  ],
  3: [
    {
      topic: "Graphical Representation & Consistency",
      learningOutcome: "Interpret intersecting, parallel, and coincident lines via coefficient ratios a1/a2, b1/b2, c1/c2.",
      competencyTag: "Conceptual Understanding",
      weightage: 30,
    },
    {
      topic: "Substitution & Elimination Methods",
      learningOutcome: "Solve pairs of linear equations algebraically using substitution and elimination accurately.",
      competencyTag: "Procedural Fluency",
      weightage: 40,
    },
    {
      topic: "Word Problems & Reducible Equations",
      learningOutcome: "Model real-life situations (age, upstream/downstream, fractions) as linear equation pairs and solve them.",
      competencyTag: "Real-World Application",
      weightage: 30,
    },
  ],
  4: [
    {
      topic: "Standard Form & Modeling Situations",
      learningOutcome: "Represent verbal and geometric contexts as standard quadratic equations ax^2 + bx + c = 0.",
      competencyTag: "Real-World Application",
      weightage: 20,
    },
    {
      topic: "Solution by Factorisation",
      learningOutcome: "Find roots of quadratic equations by splitting the middle term and verify solutions.",
      competencyTag: "Procedural Fluency",
      weightage: 25,
    },
    {
      topic: "Completing the Square & Quadratic Formula",
      learningOutcome: "Apply the quadratic formula cleanly to solve equations with rational and irrational roots.",
      competencyTag: "Problem Solving",
      weightage: 30,
    },
    {
      topic: "Discriminant & Nature of Roots",
      learningOutcome: "Use b^2 - 4ac to classify distinct real, equal real, or non-real roots and determine unknown parameters.",
      competencyTag: "Conceptual Understanding",
      weightage: 25,
    },
  ],
  5: [
    {
      topic: "AP Definition & Common Difference",
      learningOutcome: "Identify arithmetic progressions from sequences and determine first term a and common difference d.",
      competencyTag: "Conceptual Understanding",
      weightage: 20,
    },
    {
      topic: "nth Term of an AP",
      learningOutcome: "Use a_n = a + (n - 1)d to find unknown terms, term positions, or check membership in a progression.",
      competencyTag: "Problem Solving",
      weightage: 40,
    },
    {
      topic: "Sum of First n Terms",
      learningOutcome: "Compute S_n and solve multi-step word problems involving installments, stacking, or savings.",
      competencyTag: "Real-World Application",
      weightage: 40,
    },
  ],
  6: [
    {
      topic: "Basic Proportionality Theorem (Thales)",
      learningOutcome: "State, prove, and apply Thales theorem and its converse to line segments parallel to a triangle side.",
      competencyTag: "Reasoning & Proof",
      weightage: 35,
    },
    {
      topic: "Criteria for Similarity (AAA, SAS, SSS)",
      learningOutcome: "Prove triangle similarity using AAA, SAS, and SSS criteria and deduce proportional sides.",
      competencyTag: "Reasoning & Proof",
      weightage: 35,
    },
    {
      topic: "Areas & Pythagoras Applications",
      learningOutcome: "Relate area ratios of similar triangles to squared side ratios and solve right-triangle proof problems.",
      competencyTag: "Problem Solving",
      weightage: 30,
    },
  ],
  7: [
    {
      topic: "Distance Formula & Collinearity",
      learningOutcome: "Calculate distance between coordinate pairs and classify triangles, quadrilaterals, or equidistant points.",
      competencyTag: "Procedural Fluency",
      weightage: 40,
    },
    {
      topic: "Section Formula & Midpoint",
      learningOutcome: "Find coordinates of points dividing a segment in ratio m:n and determine division ratios.",
      competencyTag: "Problem Solving",
      weightage: 40,
    },
    {
      topic: "Area of Triangle in Coordinate Plane",
      learningOutcome: "Compute triangle area using vertex coordinates and verify collinearity via zero area.",
      competencyTag: "Conceptual Understanding",
      weightage: 20,
    },
  ],
  8: [
    {
      topic: "Trigonometric Ratios of Acute Angles",
      learningOutcome: "Define and evaluate sin, cos, tan, cosec, sec, cot ratios in right triangles.",
      competencyTag: "Conceptual Understanding",
      weightage: 30,
    },
    {
      topic: "Standard Angles (0 to 90 degrees)",
      learningOutcome: "Evaluate trigonometric expressions at 0, 30, 45, 60, and 90 degrees and solve angle equations.",
      competencyTag: "Procedural Fluency",
      weightage: 30,
    },
    {
      topic: "Trigonometric Identities",
      learningOutcome: "Prove and simplify trigonometric identities using Pythagorean relations.",
      competencyTag: "Reasoning & Proof",
      weightage: 40,
    },
  ],
};

export function getSeedTopicsForChapter(chapterNumber) {
  const ch = CHAPTER_BY_NUMBER.get(Number(chapterNumber));
  if (!ch) return [];

  const configured = SEED_MATHS_TOPICS_BY_CHAPTER[ch.number];
  const entries = configured || [
    {
      topic: `${ch.title} — Core Concepts & Definitions`,
      learningOutcome: `Explain foundational definitions and theorems in ${ch.title} with NCERT examples.`,
      competencyTag: "Conceptual Understanding",
      weightage: 40,
    },
    {
      topic: `${ch.title} — Problem Solving & Applications`,
      learningOutcome: `Apply formulas and procedures from ${ch.title} to multi-step competency problems.`,
      competencyTag: "Problem Solving",
      weightage: 60,
    },
  ];

  return entries.map((item) => ({
    board: "CBSE",
    classLevel: "Class 10",
    subject: "Mathematics",
    chapterNumber: ch.number,
    chapter: ch.title,
    ncertSourceFile: ch.sourceFile,
    ...item,
  }));
}
