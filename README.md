# KakshaAI

**AI-Assisted Competency-Based Assessment Generation, CBSE Pre-Board Paper Authoring, and Post-Test Diagnostics for Teachers**

A MERN stack system aligned with **NEP 2020**, **NCF-SE 2023**, and the **CBSE Class X Mathematics (Standard — Code 041)** board examination design. KakshaAI combines an NCERT vector knowledge base, a deterministic black-and-white SVG/HTML figure engine, RAG-backed Gemini question generation with a 5-stage verification pipeline, a backtracking CBSE 80-mark pre-board assembler, and an A4 print-ready exam paper studio.

---

## Key Capabilities

- **NCERT Knowledge Base & Vector Retrieval (`/knowledge-search`):**
  - LaTeX-safe markdown chunker (~200–400 words with overlap, preserving `$...$` and `$$...$$` formulas).
  - Gemini embeddings (`gemini-embedding-001`, 768 dimensions) stored in MongoDB `Chunk` documents with idempotent upserts.
  - MongoDB Atlas `$vectorSearch` with automatic in-Node cosine similarity fallback (`POST /api/knowledge/search`).
- **Deterministic Exam Figure Engine (`/figures-demo`):**
  - 9 pure React/SVG (and monochrome HTML table) components sized for a 6 cm print column: `polynomialGraph`, `linearPairGraph`, `similarTriangles`, `circleTangents`, `circleSectorSegment`, `heightsDistances`, `combinedSolid`, `frequencyTable`, and `coordinatePlane`.
  - Shared Zod schema (`shared/figureSpec.schema.js`) used by both client and server; raw SVG from LLMs is never accepted.
  - Deterministic alt-text generation and a flagged `"Figure unavailable"` fallback box.
- **RAG Question Generation & Teacher Review (`/generate-review`):**
  - `POST /api/questions/generate` retrieves chapter chunks inside untrusted delimiters and calls Gemini (`@google/genai`) with structured JSON `responseSchema`.
  - Per-type CBSE prompt templates (`mcq`, `assertion_reason`, `vsa`, `sa`, `la`, `case`).
  - 5-stage pre-save validation pipeline: (a) quality gate, (b) restricted `mathjs` numeric re-check, (c) independent second Gemini solve, (d) embedding cosine near-duplicate detection, and (e) shared Zod `figureSpec` validation.
  - Failing items are saved as `rejected` with reasons; passing items save as `draft` for teacher **Approve / Edit / Reject** review, with per-item `AuditLog` entries and dedicated rate limiting.
- **CBSE Class X Mathematics (Standard) Pre-Board Studio (`/preboard-paper`, `/paper/:id`):**
  - Official 80-mark, 38-question blueprint (`Server/src/config/cbseMathBlueprint.js`): Section A (`20 × 1`: 18 MCQ + 2 Assertion-Reason), B (`5 × 2`, 2 internal choices), C (`6 × 3`, 2 internal choices), D (`4 × 5`, 2 internal choices), E (`3 × 4` case studies with `1+1+2` sub-parts and internal choice on `(iii)`).
  - Backtracking assembler enforcing zero reuse, chapter spread, all 14 rationalized chapters, unit targets (`±2` marks), and `≥ 50%` competency-based marks, with a detailed shortfall report when the bank is incomplete.
  - Print-ready A4 layout at `/paper/:id` with KaTeX math rendering, standard Assertion-Reason directions printed once before Q19, `(a) / OR / (b)` internal choices, inline figures, and a separate **Answer Key & Marking Scheme** view.
  - Conformance CLI (`npm run check:paper <assessmentId>`).
- **Curriculum, Teaching Planner, Diagnostics & Remediation:**
  - Rationalized 14-chapter CBSE Class X Mathematics corpus scanner (deduplicated local PDFs + previous-year board papers), period-wise teaching plans, post-test diagnostics, and remediation tracking.

---

## Technology Stack

- **Frontend:** React 19, Vite 8, React Router, KaTeX, Recharts, Zod, Lucide Icons
- **Backend:** Node.js (ESM), Express, Mongoose, Zod, `mathjs`, `pdf-parse`, `helmet`, `express-mongo-sanitize`, `express-rate-limit`
- **Database:** MongoDB / MongoDB Atlas Vector Search
- **AI:** Google Gemini (`@google/genai` — `gemini-helium` for structured generation/verification, `gemini-embedding-001` for embeddings)

---

## Repository Structure

```text
KakshaAI/
├── shared/
│   └── figureSpec.schema.js         # Shared Zod schema + alt-text builder (client & server)
├── client/
│   └── src/
│       ├── components/common/       # Shared UI primitives & KaTeX MathText
│       ├── figures/                 # 9 deterministic exam figure components + /figures-demo
│       ├── features/
│       │   ├── curriculum/          # Curriculum & NCERT corpus browser
│       │   ├── knowledge/           # /knowledge-search (semantic vector search + KaTeX)
│       │   ├── questions/           # /generate-review (RAG generator + 5-stage review queue)
│       │   ├── preboard/            # /preboard-paper & /paper/:id (CBSE A4 paper + Answer Key)
│       │   ├── papers/              # /board-sample-papers (PYQ archive studio)
│       │   ├── planner/             # Teaching planner
│       │   ├── assessments/         # Assessment studio
│       │   ├── diagnostics/         # Post-test diagnostics
│       │   └── remediation/         # Targeted remediation
│       ├── layouts/
│       ├── pages/
│       ├── services/
│       └── store/
├── Server/
│   ├── data/
│   │   ├── ncert/                   # Gitignored cleaned chapter-XX.md files
│   │   └── sample/chapter-demo.md   # Committed original demo chapter
│   ├── scripts/
│   │   ├── ingestNcert.js           # PDF corpus indexer
│   │   └── checkPaper.js            # CBSE blueprint conformance CLI
│   ├── src/
│   │   ├── config/                  # env.js (Zod), db.js, cbseMathBlueprint.js
│   │   ├── constants/               # ncertCatalog.js (14 rationalized chapters)
│   │   ├── controllers/
│   │   ├── ingest/                  # chunker.js, ingest.js, createVectorIndex.js
│   │   ├── middleware/              # requireAuth, requireDb, errorHandler
│   │   ├── models/                  # Topic, Chunk, Question, Assessment, AuditLog, PyqPaper, SamplePaper
│   │   ├── prompts/                 # Per-type CBSE prompt templates (mcq, assertion_reason, vsa, sa, la, case)
│   │   ├── routes/
│   │   ├── seed/                    # curriculum.js (14 chapters + seed bank), seed.js (with quality audit)
│   │   ├── services/
│   │   │   ├── assessment/          # preboard.service.js, paperConformance.service.js
│   │   │   ├── audit/
│   │   │   ├── llm/                 # questionGenerator.service.js, questionValidators.service.js
│   │   │   ├── papers/
│   │   │   ├── rag/
│   │   │   ├── embedding.service.js
│   │   │   └── retrieval.service.js
│   │   └── validators/
│   └── tests/unit/
└── data/
    ├── ncert-chunks/                # Local NCERT PDFs & Windows junction to Class-10-maths-material
    └── pyqs/                        # Private PYQ uploads
```

---

## Setup & Running Locally

### 1. Environment Configuration (`Server/.env`)
Copy `Server/.env.example` to `Server/.env` and fill in your values:

```env
PORT=5000
MONGO_URI=your_mongodb_connection_string
CLIENT_URL=http://localhost:5173
NODE_ENV=development
GEMINI_API_KEY=your_google_ai_studio_key
GEMINI_MODEL=gemini-helium
EMBEDDING_MODEL=gemini-embedding-001
EMBEDDING_DIM=768
VECTOR_INDEX_NAME=chunk_embedding_index
DUPLICATE_SIMILARITY_THRESHOLD=0.90
```

> `GEMINI_API_KEY` is never logged or committed. `Server/.env` is gitignored.

### 2. Install & Run
```bash
# Backend (port 5000)
cd Server
npm install
npm run seed          # Seeds 14 Class X Maths topics + audited sample questions
npm run dev

# Frontend (port 5173, proxies /api -> localhost:5000)
cd client
npm install
npm run dev
```
Or run `npm run start:local` from the repository root to launch both together.

---

## NCERT Embeddings, Ingestion & Vector Search

1. Place cleaned chapter markdown files in `Server/data/ncert/chapter-XX.md` (gitignored), or use the committed original sample file `Server/data/sample/chapter-demo.md`.
2. Run ingestion from `Server/`:
   ```bash
   npm run ingest -- --chapter 4     # Ingest Server/data/ncert/chapter-04.md
   npm run ingest                    # Ingest all chapter-XX.md files
   npm run ingest -- --sample        # Demo ingestion with chapter-demo.md
   ```
   Ingestion is idempotent and keeps inline `$...$` and display `$$...$$` LaTeX blocks intact.
3. Create (or update) the MongoDB Atlas Vector Search index from `Server/`:
   ```bash
   npm run index:vector
   ```
   If Atlas Vector Search is unavailable (e.g., local MongoDB), `POST /api/knowledge/search` automatically falls back to in-Node cosine similarity and logs which path was used.

---

## Verifying a Generated Paper & Running Tests

```bash
# From Server/
npm test                              # Runs all unit tests (validators, chunker, figures, blueprint, conformance, OMR)
npm run check:paper <assessmentId>    # Verifies a generated paper against cbseMathBlueprint.js (exits non-zero on failure)
npm run omr:selftest                  # Synthetic OMR accuracy benchmark (target >= 99% on rotated/skewed/noisy sheets)

# From client/
npm run lint                          # Oxlint check
npm run build                         # Production Vite build
```

---

## OMR Sheet Generator & Browser Reader (`/omr`)

KakshaAI includes an end-to-end OMR workflow for objective questions (MCQ & Assertion-Reason, 4 options `A–D`, up to 60 questions):

- **Single-Source-of-Truth Layout (`Server/src/omr/layout.js`):** A4 (`210 mm × 297 mm`) coordinates in millimetres — four `10 mm` solid corner fiducial squares, `4.5 mm` bubbles at `7 mm` row pitch (up to 3 columns), 6-digit roll-number grid (`0–9`), set-code bubbles (`A–D`), and a QR region encoding `{ assessmentId, layoutVersion, setCode }`. Persisted on the `Assessment` document so generator and reader share identical geometry.
- **Multi-Set PDF & Answer Key Generator:** `POST /api/assessments/:id/omr` outputs a high-contrast black-and-white A4 PDF (`pdf-lib` + `qrcode`). Sets `B`, `C`, and `D` deterministically shuffle MCQ option orders while keeping Assertion-Reason options fixed and storing the exact mapping for `GET /api/assessments/:id/omr/key`.
- **On-Device Browser OMR Reader:** Runs locally in the teacher's browser using OpenCV.js (with a deterministic JS fallback in `shared/omrReaderCore.js`), `pdfjs-dist` (multi-page PDF scans), and `jsQR`. Student sheet images never leave the teacher's device and are cleared from browser memory after scoring unless the teacher opts in.
- **Privacy & Analytics:** `POST /api/assessments/:id/omr/score` stores per-question results in `Response` using a pseudonymous `studentId = SHA-256(rollNumber + ":" + classSalt)` (no student names or images stored), supports negative marking and blank-as-zero rules, exports formula-safe class CSVs (`GET /api/assessments/:id/omr/results.csv`), and feeds class/question/chapter analytics (`GET /api/assessments/:id/omr/analytics`).

### OMR Printing Instructions (Important)

To keep fiducial and bubble coordinates exact for optical scanning:

1. **Paper Size:** Select **A4 (`210 mm × 297 mm`)**, Portrait orientation.
2. **Scale:** Set print scaling to **100% / Actual Size**. **Do NOT use "Fit to Page", "Shrink to Fit", or "Fit to Printable Area"** — scaling distorts bubble alignment relative to the layout coordinates.
3. **Color & Contrast:** Print in **Black & White / Monochrome** at standard or high contrast (`≥ 300 DPI`). Ensure all four `10 mm` solid black corner squares print crisply without clipping.
4. **Student Filling:** Instruct students to use a **black or blue ballpoint pen** and fill bubbles completely without stray marks outside the circle.
5. **Scanning / Photography:** Place the sheet flat on a contrasting surface under even lighting, keeping all 4 corner squares visible inside the frame.

---

## Sharing Localhost Without Deploying (Live Demo with Guide)

Because Vite proxies `/api` to `http://localhost:5000` and `client/vite.config.js` allows tunnel hostnames (`.trycloudflare.com`, `.ngrok-free.app`, `.loca.lt`), you only need to expose **port `5173`** while both servers are running on your laptop:

1. Start both backend (`5000`) and frontend (`5173`).
2. Run a free **Cloudflare Quick Tunnel** (no account required):
   ```powershell
   winget install Cloudflare.cloudflared   # first time only
   cloudflared tunnel --url http://localhost:5173
   ```
3. Share the generated `https://<random-name>.trycloudflare.com` URL with your guide. Access stops automatically as soon as you press `Ctrl + C` or shut down your laptop.

---

## Key API Endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `POST` | `/api/knowledge/search` | Semantic vector search over NCERT chunks (`{ query, chapterNo?, topK? }`, max 300 chars) |
| `GET` | `/api/topics` | List CBSE Class X Mathematics topics (14 rationalized chapters) |
| `GET` | `/api/questions` | List question bank items (`?status=&type=&chapterNo=&topicId=`) |
| `POST` | `/api/questions` | Create a question (validated by quality gate + shared `figureSpec` schema) |
| `POST` | `/api/questions/generate` | Rate-limited RAG + Gemini structured question generation with 5-stage validators |
| `PATCH` | `/api/questions/:id` | Edit question fields |
| `PATCH` | `/api/questions/:id/approve` | Run quality gate and approve question into pre-board bank |
| `PATCH` | `/api/questions/:id/reject` | Reject a question with reason + audit log |
| `GET` | `/api/assessments/preboard/default-blueprint` | Fetch official CBSE 80-mark Class X Maths (Standard) blueprint |
| `POST` | `/api/assessments/preboard` | Assemble a non-repeating pre-board paper with coverage & shortfall report |
| `GET` | `/api/assessments/:id` | Fetch a saved assessment for `/paper/:id` (Question Paper + Answer Key view) |

---

## Automatic Local MongoDB Reconnection

- The server starts immediately and retries MongoDB every 30 seconds.
- In MongoDB Atlas, keep your laptop's current public IPv4 address in **Security → Network Access** so Atlas accepts connections.

## Safety and Data Considerations

- All AI-generated questions enter as reviewable drafts (or auto-rejected if any validator fails) and require explicit teacher approval before appearing on a pre-board paper.
- Retrieved NCERT text is isolated inside untrusted delimiters so prompt injection inside documents is ignored.
- Raw SVG/HTML markup is rejected by the shared Zod `figureSpec` schema; only deterministic React/SVG templates render figures.
- API keys (`GEMINI_API_KEY`, `MONGO_URI`, `JWT_SECRET`) are validated with Zod, gitignored, and never logged.
