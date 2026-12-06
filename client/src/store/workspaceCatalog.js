export const SUBJECT_OPTIONS = [
  {
    id: 'cbse-10-maths',
    board: 'CBSE',
    classLevel: 'Class 10',
    subject: 'Mathematics',
    corpusLabel: 'NCERT Class 10 Maths (18 PDFs + CFPQ)',
    chapters: [
      { number: 1, title: 'Real Numbers', sourceFile: 'jemh101.pdf' },
      { number: 2, title: 'Polynomials', sourceFile: 'jemh102.pdf' },
      { number: 3, title: 'Pair of Linear Equations in Two Variables', sourceFile: 'jemh103.pdf' },
      { number: 4, title: 'Quadratic Equations', sourceFile: 'jemh104.pdf' },
      { number: 5, title: 'Arithmetic Progressions', sourceFile: 'jemh105.pdf' },
      { number: 6, title: 'Triangles', sourceFile: 'jemh106.pdf' },
      { number: 7, title: 'Coordinate Geometry', sourceFile: 'jemh107.pdf' },
      { number: 8, title: 'Introduction to Trigonometry', sourceFile: 'jemh108.pdf' },
      { number: 9, title: 'Some Applications of Trigonometry', sourceFile: 'jemh109.pdf' },
      { number: 10, title: 'Circles', sourceFile: 'jemh110.pdf' },
      { number: 11, title: 'Constructions', sourceFile: 'jemh111.pdf' },
      { number: 12, title: 'Areas Related to Circles', sourceFile: 'jemh112.pdf' },
      { number: 13, title: 'Surface Areas and Volumes', sourceFile: 'jemh113.pdf' },
      { number: 14, title: 'Statistics', sourceFile: 'jemh114.pdf' },
      { number: 15, title: 'Probability', sourceFile: 'jemh115.pdf' },
    ],
  },
  {
    id: 'cbse-10-science',
    board: 'CBSE',
    classLevel: 'Class 10',
    subject: 'Science',
    corpusLabel: 'Target prototype track (pending PDF ingestion)',
    chapters: [
      { number: 1, title: 'Chemical Reactions and Equations', sourceFile: null },
      { number: 2, title: 'Acids, Bases and Salts', sourceFile: null },
      { number: 6, title: 'Life Processes', sourceFile: null },
      { number: 10, title: 'Light — Reflection and Refraction', sourceFile: null },
    ],
  },
]

export const COMPETENCY_OPTIONS = [
  'Conceptual Understanding',
  'Procedural Fluency',
  'Problem Solving',
  'Reasoning & Proof',
  'Real-World Application',
]

export const DEFAULT_SCOPE = {
  subjectId: 'cbse-10-maths',
  chapterNumber: 4,
}
