process.env.MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/kakshaai-test";
process.env.CLIENT_URL = process.env.CLIENT_URL || "http://localhost:5173";
process.env.NODE_ENV = "test";

const { default: request } = await import("supertest");
const { default: app } = await import("../src/app.js");

describe("Pre-Board & Board sample paper API", () => {
  test("Server board paper library route returns stored previous-year papers", async () => {
    const response = await request(app).get("/api/papers/library?subject=Mathematics");
    expect(response.status).toBe(200);
    expect(Array.isArray(response.body.papers)).toBe(true);
    expect(response.body.totalInLibrary).toBeGreaterThan(0);
  });

  test("PYQ registry route returns serverLibrary even when DB is disconnected", async () => {
    const response = await request(app).get("/api/papers/pyq?subject=Mathematics");
    expect(response.status).toBe(200);
    expect(Array.isArray(response.body.serverLibrary)).toBe(true);
  });

  test("PYQ route rejects invalid non-numeric year parameter with 400", async () => {
    const response = await request(app).get("/api/papers/pyq?year=invalid");
    expect(response.status).toBe(400);
  });

  test("sample-paper generate route rejects empty payload with 400", async () => {
    const response = await request(app).post("/api/sample-papers/generate").send({});
    expect(response.status).toBe(400);
  });

  test("sample-paper generate route creates an 80-mark CBSE pre-board draft grounded in server papers", async () => {
    const response = await request(app)
      .post("/api/sample-papers/generate")
      .send({
        board: "CBSE",
        classLevel: "Class 10",
        subject: "Mathematics",
        examYear: 2027,
        patternPreset: "CBSE Class 10 Standard (80 Marks)",
        paperStream: "Standard",
        totalMarks: 80,
        durationMinutes: 180,
        sections: [
          { name: "Section A", type: "MCQ", count: 20, marksPerQuestion: 1 },
          { name: "Section B", type: "Short Answer", count: 5, marksPerQuestion: 2 },
          { name: "Section C", type: "Short Answer", count: 6, marksPerQuestion: 3 },
          { name: "Section D", type: "Long Answer", count: 4, marksPerQuestion: 5 },
          { name: "Section E", type: "Case-Based", count: 3, marksPerQuestion: 4 },
        ],
      });
    expect(response.status).toBe(201);
    expect(response.body.paper.totalMarks).toBe(80);
    expect(response.body.paper.sections.length).toBe(38);
    expect(response.body.paper.validation.marksSumValid).toBe(true);
    expect(response.body.paper.validation.formatValid).toBe(true);
  }, 20000);
});
