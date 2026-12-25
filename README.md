# KakshaAI

**AI-Assisted Competency-Based Assessment Generation and Post-Test Diagnostics for Teachers**

A MERN stack system aligned with NEP 2020 and NCF-SE 2023. KakshaAI helps teachers turn NCERT chapter scope into period-wise teaching plans, competency-tagged assessments, post-test diagnostics, and targeted remedial instruction.

## Project Scope

- Generate period-wise teaching plans from chapter scope, topic weightage, and weekly periods.
- Generate MCQs, short-answer questions, and case-based assessments with answer keys and Bloom's taxonomy tags.
- Validate generated assessments through answer checking, duplicate detection, and format validation.
- Analyze uploaded response CSVs using item difficulty, discrimination index, topic-wise mastery, and distractor analysis.
- Generate reviewable class and student diagnostic reports with React and Recharts.
- Recommend remedial lecture plans ranked by topic error rate and syllabus weightage.
- Support retrieval-augmented generation (RAG) over indexed NCERT textbook content.
- Keep teachers in control of every generated output through a review and approval workflow.

## Technology Stack

### Frontend

- React
- Vite
- Recharts

### Backend

- Node.js
- Express.js
- MongoDB
- MongoDB Atlas Vector Search
- REST APIs

### AI and Knowledge

- Gemini or OpenAI APIs
- Local Ollama models
- NCERT textbook retrieval

## Repository Structure

```text
KakshaAI/
├── client/
│   ├── public/
│   └── src/
│       ├── assets/
│       ├── components/
│       │   └── common/
│       ├── features/
│       │   ├── curriculum/
│       │   ├── planner/
│       │   ├── assessments/
│       │   ├── diagnostics/
│       │   └── remediation/
│   │   └── papers/  (board sample paper studio)
│       ├── hooks/
│       ├── layouts/
│       ├── pages/
│       ├── services/
│       ├── store/
│       └── styles/
├── Server/
│   ├── scripts/
│   └── src/
│       ├── config/
│       ├── constants/
│       ├── controllers/
│       ├── middleware/
│       ├── models/
│       ├── routes/
│       ├── services/
│       │   ├── llm/
│       │   ├── rag/
│       │   ├── assessment/
│       │   ├── diagnostics/
│       │   ├── remediation/
│       │   ├── csv/
│       │   └── security/
│       ├── types/
│       ├── utils/
│       ├── validators/
│       └── jobs/
├── data/
│   ├── ncert-chunks/
│   ├── pyqs/  (private PYQ registry uploads)
│   └── sample-responses/
├── uploads/
│   └── responses/
└── docs/
```

## Class 10 Mathematics Corpus Link

The repository includes a Windows junction at `data/ncert-chunks/Class-10-maths-material`
linked to `C:\Users\invin\KakshaAI\class 10 maths material`. It makes the local NCERT
chapters, competency papers, question banks, sample papers, and board papers available
to the corpus scanner and ingestion scripts. Run `npm run seed:ncert` from `Server/`
after configuring MongoDB to index all PDF material.

## NCERT Embeddings, Ingestion, and Vector Search

KakshaAI supports semantic retrieval over cleaned CBSE Class X Mathematics markdown chapters using `@google/genai` embeddings (`gemini-embedding-001`, 768 dimensions by default) and MongoDB Atlas Vector Search (with an automatic in-Node cosine similarity fallback).

1. **Configure environment variables** in `Server/.env` (see `Server/.env.example`):
   - `MONGO_URI` — MongoDB connection string
   - `GEMINI_API_KEY` — Google Gemini API key (never committed or logged)
   - `EMBEDDING_MODEL=gemini-embedding-001`
   - `EMBEDDING_DIM=768`
   - `VECTOR_INDEX_NAME=chunk_embedding_index`

2. **Place cleaned chapter markdown files** in `Server/data/ncert/chapter-XX.md` (gitignored), or test with the committed demo file `Server/data/sample/chapter-demo.md`.

3. **Run ingestion** from `Server/`:
   ```bash
   # Ingest a specific chapter (e.g. Server/data/ncert/chapter-04.md)
   npm run ingest -- --chapter 4

   # Ingest all chapter-XX.md files in Server/data/ncert/
   npm run ingest

   # Demo ingestion using the committed original sample file
   npm run ingest -- --sample
   ```
   Ingestion is idempotent (safe to re-run without creating duplicate chunks) and preserves inline `$...$` and display `$$...$$` LaTeX blocks.

4. **Create the MongoDB Atlas Vector Search index** from `Server/`:
   ```bash
   npm run index:vector
   ```
   This creates (or updates) the `vectorSearch` index on `chunks.embedding` with `numDimensions = EMBEDDING_DIM` and `cosine` similarity. If you are running local MongoDB without Atlas Vector Search, `POST /api/knowledge/search` automatically falls back to in-Node cosine similarity and logs which path was used.

## MongoDB Collections

- `users`
- `topics`
- `chunks`
- `plans`
- `questions`
- `assessments`
- `responses`
- `reports`
- `pyqpapers`
- `samplepapers`
- `auditlogs`

## Board Sample Paper API

- `GET /api/papers/pyq` lists private, server-stored PYQ registry entries.
- `POST /api/papers/pyq/upload` uploads PDF, JSON, or CSV metadata and stores a SHA-256 checksum.
- `POST /api/sample-papers/generate` creates a marks-balanced draft from the blueprint, NCERT chunks, and selected PYQs.
- `GET /api/sample-papers/:id` retrieves a draft or approved paper.
- `PATCH /api/sample-papers/:id` edits, reorders, saves, or approves paper questions.

PYQ files are stored outside static/public execution under `data/pyqs/`. PDF/OCR extraction,
provider-backed embeddings, MongoDB Atlas Vector Search retrieval, and LLM drafting are
represented by TODO stubs and will require separate integration. Set `JWT_SECRET` in the
server environment before production use; development mode provides a clearly marked
non-production authentication bypass.

## Prototype Target

The prototype will initially cover one board, class, and subject. The proposed target is **CBSE Class X Science**.

## Semester I Work

- Literature review
- MERN application architecture
- NCERT knowledge base
- Period-wise teaching planner
- Assessment generator and validators
- Basic React and Recharts dashboard

## Semester II Work

- Advanced misconception analysis
- Remediation planning
- Security hardening
- Evaluation using synthetic data
- Teacher ratings for correctness, curriculum alignment, and clarity
- Comparison against a plain-LLM baseline

## Safety and Data Considerations

- All AI-generated content remains a reviewable draft.
- LLM outputs should be checked against source context.
- Prompt-injection and unsafe input handling should be protected at the backend.
- Student data and uploaded response files should be handled according to privacy requirements.
