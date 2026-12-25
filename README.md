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
