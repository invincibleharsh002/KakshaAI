export function calculateBlueprintMarks(sections) {
  return sections.reduce(
    (sum, section) => sum + section.count * section.marksPerQuestion,
    0,
  );
}

export function validateBlueprint(payload) {
  const configuredMarks = calculateBlueprintMarks(payload.sections);
  if (configuredMarks !== payload.totalMarks) {
    return {
      valid: false,
      configuredMarks,
      message: `Blueprint marks sum to ${configuredMarks}, but totalMarks is ${payload.totalMarks}.`,
    };
  }
  return { valid: true, configuredMarks, message: "Blueprint marks are balanced." };
}

export function validateAnswerKey(questions) {
  return questions.every(
    (question) =>
      String(question.answer || "").trim().length > 0 &&
      !String(question.answer).includes("TODO") &&
      String(question.markingScheme || "").trim().length > 0 &&
      !String(question.markingScheme).includes("TODO"),
  );
}

export function validateQuestionFormat(questions) {
  return questions.every(
    (question) =>
      String(question.prompt || "").trim().length >= 3 &&
      Number.isInteger(question.marks) &&
      question.marks >= 0,
  );
}
