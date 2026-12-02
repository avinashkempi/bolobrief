# BoloBrief

**Speak to your AI project partner. Clarify the requirements. Protect your work.**

BoloBrief is a voice-first AI requirements, scope baseline, and change-ledger application built for IT professionals across roles (engineers, architects, leads, product/project managers, consultants, and independent teams). It turns informal spoken conversations (including Kannada-English and Hindi-English code-switching) into structured requirements, immutable scope baselines, evidence-backed change decisions, and read-only technical feasibility investigations.

## Key Features

- **Voice-First Project Intake**: Record project discussions in English (`en-IN`), Kannada (`kn-IN`), Hindi (`hi-IN`), Tamil, Telugu, Marathi, or Auto-detect via browser `MediaRecorder` + local STT (`faster-whisper` / `SraVaani-1.0`) or Groq Whisper, with editable transcript confirmation and critical-value (budget/deadline/quantity) verification.
- **Intelligent Requirement Clarification**: Powered by local Qwen3.5 9B (Ollama) or Groq, extracts structured requirements with provenance (`confirmed`, `inferred`, `assumed`, `client-approved`), surfaces duplicates/conflicts, and asks one targeted follow-up question at a time.
- **Immutable Scope Baseline & Versioning**: Generates an editable scope agreement with deliverables, exclusions, assumptions, timeline, budget, and acceptance criteria. Approving locks an immutable baseline (`v1`) with version history and printable PDF export.
- **Scope Change Detection ("New Client Request")**: Compares new spoken or typed requests against the approved baseline, classifies each aspect (`already_included`, `outside_scope`, `modification`, `conflict`, `needs_clarification`), and supports `approve` (creating `v(n+1)`), `reject`, and `defer` workflows.
- **Technical Feasibility Investigation**: Investigates technical questions against a read-only local repository or GitHub repo, citing exact file paths and line numbers while separating verified findings from assumptions and unknowns.
- **Stakeholder Review Links**: Generates expiring, revocable, read-only review links (`/review/:token`) for attributed stakeholder comments, change requests, and approvals.
- **Zero-Secret Demo Mode**: Starts out-of-the-box without API keys or downloaded model weights, clearly labeling Demo / Local / External modes.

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

Open `http://localhost:5173`. The app starts with a seeded demo project (**ShopKart E-Commerce Platform**) and runs in Demo Mode when local AI services are offline.

## Native macOS Startup (With Local AI & Speech Models)

### Prerequisites
- Node.js `>=22.13.0`
- Optional: [Ollama](https://ollama.com/) with `qwen3.5:9b` (`ollama pull qwen3.5:9b`)
- Optional: Python 3.12 virtual environments for STT (`services/stt`) and TTS (`services/tts`)

### Run Everything
```bash
./start.sh
```

Or start components manually:
```bash
# 1. Backend (port 3001)
cd server && npm install && npm run seed && npm start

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

# Optional live-model smoke test (requires local Ollama/STT/TTS or GROQ_API_KEY)
cd server && npm run test:live

# Frontend unit & component tests + production build
cd client && npm test && npm run build
```

## Privacy & Security

- All project data is stored locally in SQLite (`server/data/bolobrief.db`).
- Uploaded STT audio files are deleted immediately after transcription (`unlinkSync`).
- Reference-voice uploads require explicit consent and are never served statically over HTTP.
- API routes include configurable in-memory rate limiting (`RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW_MS`).
- Export any project as JSON (`GET /api/projects/:id/export` or **Export JSON** in the project header), or wipe all local data anytime from **Settings → Delete All Local Project Data**.
