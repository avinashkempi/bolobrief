# BoloBrief

BoloBrief helps you verify a spoken or typed account, check it against a reference and decide what to confirm.

- **Review a client brief.** Create a project or open an existing one. Review deliverables, responsibilities and dependencies, answer questions, and draft an editable scope. Approve the scope to lock a baseline, then compare new client requests against it while keeping earlier versions.
- **Check a renovation quote.** Record or type bathroom site notes and optionally paste an existing quote. Review source excerpts and questions on measurements, materials, inclusions and exclusions. Save agreed details to build a draft, then edit and save the wording. Unanswered checklist items remain open in the generated draft.
- **Voice or text.** Both workflows use the existing multilingual speech providers and editable transcripts. Bathroom checklist reviews work offline on typed notes, with English phrase matching. Client brief analysis uses clearly labelled sample results when the configured LLM is unavailable.
- **Existing project tools.** Scope export, project JSON export, read-only technical feasibility and revocable stakeholder review links remain available from client projects.

Start in **Tasks**. Open **Projects** for the client project library, or select a saved bathroom review on the Tasks page.

## Architecture

```
bolobrief/
├── client/                 # React 19 + Vite 6 + Tailwind CSS v4 + Vitest
├── server/                 # Node.js + Express + node:sqlite (SQLite WAL)
├── services/
│   ├── shared/             # Audio conversion & validation helpers
│   ├── stt/                # FastAPI worker (faster-whisper / SraVaani-1.0, port 8001)
│   └── tts/                # FastAPI worker (edge-tts / DhVaani-0.5, port 8002)
├── docs/                   # Roadmap, functional specs, architecture, decisions, status
├── docker-compose.yml      # Multi-container setup (Demo Mode ready, no local weights needed)
└── start.sh                # Native macOS development startup script
```

## Quick Start (Docker — Zero Secrets Required)

```bash
docker compose up --build
```

Open `http://localhost:5173`. The app uses demo responses when AI services are offline. For a deterministic local run, set `DEMO_MODE=on`. Seed the sample client project with `cd server && npm run seed` when running natively.

## Native macOS Startup (With Local AI & Speech Models)

### Prerequisites
- Node.js `>=22.13.0`
- Optional: Groq hosted LLM access (`GROQ_API_KEY`)
- Optional: Python 3.12 virtual environments for STT (`services/stt`) and TTS (`services/tts`)

### Run Everything
```bash
./start.sh
```

Or start components manually:
```bash
# 1. Backend with a sample project (port 3001)
cd server && npm install && npm run seed && DEMO_MODE=on npm start

# 2. Frontend (port 5173)
cd client && npm install && npm run dev

# 3. Optional STT Worker (port 8001)
cd services/stt && ./start.sh

# 4. Optional TTS Worker (port 8002)
cd services/tts && ./start.sh
```

## Automated Tests

```bash
# Backend unit, integration, security, and multilingual regression tests
cd server && npm test

# Optional hosted LLM / speech-provider smoke test (requires GROQ_API_KEY and configured speech services)
cd server && npm run test:live

# Frontend unit & component tests + production build
cd client && npm test && npm run build
```

## Privacy and data

- Client projects and renovation reviews are stored in SQLite (`server/data/bolobrief.db`).
- Uploaded STT audio files are deleted immediately after transcription (`unlinkSync`).
- Reference-voice uploads require explicit consent and are never served statically over HTTP.
- API routes include configurable in-memory rate limiting (`RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW_MS`).
- Export any project as JSON (`GET /api/projects/:id/export` or **Export JSON** in the project header), or wipe all local data anytime from **Settings → Delete All Local Project Data**, which also clears renovation reviews.

Development guidance is shared across IDEs in [AGENTS.md](AGENTS.md). See the [phased implementation plan](docs/01_Phase_by_Phase_Roadmap.md) and [verification status](docs/IMPLEMENTATION_STATUS.md).
