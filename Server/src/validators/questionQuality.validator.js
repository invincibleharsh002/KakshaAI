import { OPTION_KEYS } from "../models/Question.model.js";
import { figureSpecSchema } from "./figureSpec.validator.js";

export const BANNED_PLACEHOLDER_PHRASES = [
  "Focus:",
  "patterned on",
  "select the correct option",
  "Solve a structured problem",
];

const FIGURE_REFERENCE_REGEX = /\b(in the given figure|as shown)\b/i;

function collectInspectableStrings(question) {
  const strings = [];
  const push = (val) => {
    if (typeof val === "string" && val.trim()) strings.push(val);
  };

  push(question?.stem);
  push(question?.text);
  push(question?.assertion);
  push(question?.reason);
  push(question?.answerKey);
  push(question?.answer);
  push(question?.explanation);

  if (Array.isArray(question?.options)) {
    for (const opt of question.options) {
      if (typeof opt === "string") push(opt);
      else if (opt && typeof opt === "object") push(opt.text);
    }
  }

  if (Array.isArray(question?.solutionSteps)) {
    for (const step of question.solutionSteps) push(step);
  }

  if (Array.isArray(question?.markingScheme)) {
    for (const entry of question.markingScheme) push(entry?.step);
  }

  if (question?.alternative && typeof question.alternative === "object") {
    push(question.alternative.stem);
    push(question.alternative.answerKey);
    if (Array.isArray(question.alternative.solutionSteps)) {
      for (const step of question.alternative.solutionSteps) push(step);
    }
  }

  if (typeof question?.caseStudy === "string") {
    push(question.caseStudy);
  } else if (question?.caseStudy && typeof question.caseStudy === "object") {
    push(question.caseStudy.passage);
    if (Array.isArray(question.caseStudy.subParts)) {
      for (const part of question.caseStudy.subParts) {
        push(part?.text);
        push(part?.answerKey);
        if (Array.isArray(part?.solutionSteps)) {
          for (const step of part.solutionSteps) push(step);
        }
        if (part?.alternative) {
          push(part.alternative.text);
          push(part.alternative.answerKey);
        }
      }
    }
  }

  return strings;
}

/**
 * Quality gate validator used on create, approve, seed, and preboard assembly.
 * Returns { valid: boolean, errors: string[] }.
 */
export function validateQuestionQuality(question) {
  const errors = [];

  if (!question || typeof question !== "object") {
    return { valid: false, errors: ["Question payload must be an object."] };
  }

  // 1. Reject banned placeholder phrases anywhere in the question text fields.
  const allStrings = collectInspectableStrings(question);
  for (const phrase of BANNED_PLACEHOLDER_PHRASES) {
    const lowerPhrase = phrase.toLowerCase();
    if (allStrings.some((str) => str.toLowerCase().includes(lowerPhrase))) {
      errors.push(`Contains banned placeholder phrase "${phrase}".`);
    }
  }

  const stem = String(question.stem || question.text || "").trim();
  const answerKey = String(question.answerKey || question.answer || "").trim();
  const type = question.type;

  // 2. General stem / answerKey checks
  if (type !== "assertion_reason" && type !== "case" && stem.length < 5) {
    errors.push("Question stem must be at least 5 characters.");
  }
  if (!answerKey && type !== "case") {
    errors.push("answerKey is required.");
  }

  // 3. MCQ rules: exactly 4 options with keys A..D and a valid answerKey in A..D
  if (type === "mcq") {
    const options = Array.isArray(question.options) ? question.options : [];
    if (options.length !== 4) {
      errors.push(`MCQ must have exactly 4 options (found ${options.length}).`);
    } else {
      const keys = [];
      for (const opt of options) {
        if (!opt || typeof opt !== "object" || !OPTION_KEYS.includes(opt.key)) {
          errors.push("Each MCQ option must be an object { key: 'A'..'D', text }.");
          break;
        }
        if (!String(opt.text || "").trim()) {
          errors.push(`MCQ option ${opt.key} must have non-empty text.`);
        }
        keys.push(opt.key);
      }
      if (keys.length === 4 && new Set(keys).size !== 4) {
        errors.push("MCQ option keys must be unique A, B, C, D.");
      }
    }

    if (!OPTION_KEYS.includes(answerKey.toUpperCase())) {
      errors.push(`MCQ answerKey must be one of A, B, C, D (got "${answerKey || ""}").`);
    }
  }

  // 4. Assertion-Reason rules: both assertion and reason statements + valid A..D answerKey
  if (type === "assertion_reason") {
    const assertion = String(question.assertion || "").trim();
    const reason = String(question.reason || "").trim();
    if (!assertion) {
      errors.push("Assertion-Reason question requires a non-empty assertion statement.");
    }
    if (!reason) {
      errors.push("Assertion-Reason question requires a non-empty reason statement.");
    }
    if (!OPTION_KEYS.includes(answerKey.toUpperCase())) {
      errors.push(
        `Assertion-Reason answerKey must be one of A, B, C, D (got "${answerKey || ""}").`,
      );
    }
  }

  // 5. Case Study rules: structured passage + 3 sub-parts (i, ii, iii) with marks 1+1+2
  if (type === "case") {
    const cs = question.caseStudy;
    if (!cs || typeof cs !== "object" || Array.isArray(cs)) {
      errors.push("Case study question requires a structured caseStudy object with passage and subParts.");
    } else {
      if (!String(cs.passage || "").trim()) {
        errors.push("Case study requires a non-empty passage.");
      }
      const subParts = Array.isArray(cs.subParts) ? cs.subParts : [];
      if (subParts.length !== 3) {
        errors.push(`Case study requires exactly 3 sub-parts (i, ii, iii); found ${subParts.length}.`);
      } else {
        const expectedLabels = ["i", "ii", "iii"];
        const expectedMarks = [1, 1, 2];
        for (let idx = 0; idx < 3; idx += 1) {
          const part = subParts[idx];
          if (!part || part.label !== expectedLabels[idx]) {
            errors.push(`Case study sub-part ${idx + 1} must have label "${expectedLabels[idx]}".`);
          }
          if (Number(part?.marks) !== expectedMarks[idx]) {
            errors.push(
              `Case study sub-part (${expectedLabels[idx]}) must carry ${expectedMarks[idx]} mark(s) (1+1+2 pattern).`,
            );
          }
          if (!String(part?.text || "").trim()) {
            errors.push(`Case study sub-part (${expectedLabels[idx]}) must have non-empty text.`);
          }
          if (!String(part?.answerKey || "").trim()) {
            errors.push(`Case study sub-part (${expectedLabels[idx]}) must have non-empty answerKey.`);
          }
        }
      }
    }
  }

  // 6. Alternative (internal choice) sanity check if provided
  if (question.alternative) {
    if (!String(question.alternative.stem || "").trim()) {
      errors.push("Internal choice alternative must include a non-empty stem.");
    }
    if (!String(question.alternative.answerKey || "").trim()) {
      errors.push("Internal choice alternative must include a non-empty answerKey.");
    }
  }

  // 7. Validate any attached figureSpec against the shared Zod schema (no raw SVG allowed)
  const checkFigureSpec = (spec, label) => {
    if (!spec) return;
    const parsed = figureSpecSchema.safeParse(spec);
    if (!parsed.success) {
      const detail = parsed.error.issues
        .map((issue) => `${issue.path.join(".") || label}: ${issue.message}`)
        .join("; ");
      errors.push(`Invalid ${label}: ${detail}`);
    }
  };

  checkFigureSpec(question.figureSpec, "figureSpec");
  checkFigureSpec(question.alternative?.figureSpec, "alternative.figureSpec");
  checkFigureSpec(question.caseStudy?.figureSpec, "caseStudy.figureSpec");

  // 8. Require figureSpec if stem or caseStudy references "in the given figure" or "as shown"
  const mainTexts = [stem, question.assertion, question.reason].filter(Boolean);
  if (mainTexts.some((t) => FIGURE_REFERENCE_REGEX.test(String(t))) && !question.figureSpec) {
    errors.push('Stem mentions "in the given figure" or "as shown" but figureSpec is missing.');
  }

  if (question.caseStudy && typeof question.caseStudy === "object") {
    const csTexts = [
      question.caseStudy.passage,
      ...(Array.isArray(question.caseStudy.subParts)
        ? question.caseStudy.subParts.map((p) => p?.text)
        : []),
    ].filter(Boolean);
    const hasCaseFig = Boolean(question.caseStudy.figureSpec || question.figureSpec);
    if (csTexts.some((t) => FIGURE_REFERENCE_REGEX.test(String(t))) && !hasCaseFig) {
      errors.push(
        'Case study mentions "in the given figure" or "as shown" but figureSpec is missing.',
      );
    }
  }

  if (
    question.alternative?.stem &&
    FIGURE_REFERENCE_REGEX.test(String(question.alternative.stem)) &&
    !question.alternative.figureSpec
  ) {
    errors.push(
      'Alternative stem mentions "in the given figure" or "as shown" but alternative.figureSpec is missing.',
    );
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
