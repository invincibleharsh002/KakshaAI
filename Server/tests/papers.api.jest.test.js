import { jest } from "@jest/globals";

process.env.MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/kakshaai-test";
process.env.CLIENT_URL = process.env.CLIENT_URL || "http://localhost:5173";
process.env.NODE_ENV = "test";

const { default: request } = await import("supertest");
const { default: app } = await import("../src/app.js");

describe("Board sample paper API scaffold", () => {
  test("PYQ registry route is mounted", async () => {
    const response = await request(app).get("/api/papers/pyq");
    expect([401, 503]).toContain(response.status);
  });

  test("sample-paper generate route rejects missing payloads with validation or DB guard", async () => {
    const response = await request(app).post("/api/sample-papers/generate").send({});
    expect([400, 503]).toContain(response.status);
  });
});
