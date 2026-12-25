/**
 * TODO: Integrate a configured LLM provider for teacher-reviewable drafting.
 * This scaffold intentionally keeps drafting deterministic and never calls external APIs.
 */
export async function draftSamplePaperQuestions(_blueprint, _context) {
  return {
    status: "todo",
    message: "LLM drafting provider is not configured.",
    questions: [],
  };
}
