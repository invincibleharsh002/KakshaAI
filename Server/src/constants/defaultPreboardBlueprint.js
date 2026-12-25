/**
 * Default CBSE Class X Mathematics (Standard) Pre-Board Blueprint — Total 80 Marks.
 * Verify section counts and mark allocations against the current CBSE sample paper circular.
 */
export const DEFAULT_PREBOARD_BLUEPRINT = {
  title: "CBSE Class X Mathematics (Standard) — Pre-Board Examination",
  class: "Class X",
  subject: "Mathematics (Standard)",
  totalMarks: 80,
  durationMinutes: 180,
  sections: [
    {
      name: "Section A",
      label: "MCQs & Assertion-Reason",
      type: "mcq",
      allowedTypes: ["mcq", "assertion_reason"],
      count: 20,
      marksEach: 1,
      bloomMix: {},
      chapters: [],
    },
    {
      name: "Section B",
      label: "Very Short Answer (VSA)",
      type: "vsa",
      count: 5,
      marksEach: 2,
      bloomMix: {},
      chapters: [],
    },
    {
      name: "Section C",
      label: "Short Answer (SA)",
      type: "sa",
      count: 6,
      marksEach: 3,
      bloomMix: {},
      chapters: [],
    },
    {
      name: "Section D",
      label: "Long Answer (LA)",
      type: "la",
      count: 4,
      marksEach: 5,
      bloomMix: {},
      chapters: [],
    },
    {
      name: "Section E",
      label: "Case-Based Integrated Units",
      type: "case",
      count: 3,
      marksEach: 4,
      bloomMix: {},
      chapters: [],
    },
  ],
};
