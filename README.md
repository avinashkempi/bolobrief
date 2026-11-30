# BoloBrief

**Speak to your AI business partner. Clarify the requirements. Protect your work.**

BoloBrief is a voice-first AI business partner built for Indian freelancers, software developers, designers, consultants, and small digital agencies. It transforms informal spoken client conversations (including Kannada-English and Hindi-English code-switching) into structured project scope agreements and detects scope creep when clients introduce new requests later.

## Key Features

- **Voice-First Project Creation**: Record client requirements in English (`en-IN`), Kannada (`kn-IN`), Hindi (`hi-IN`), Tamil, Telugu, Marathi, or Auto-detect via browser `MediaRecorder` + SraVaani 1.0 STT, with editable transcript confirmation.
- **Intelligent Requirement Clarification**: Powered by local Qwen3.5 9B (via Ollama), extracts objectives, features, constraints, and missing info, asking one relevant follow-up question at a time in your preferred language.
- **Structured Scope Agreement & Versioning**: Generates an editable scope document with functional requirements, acceptance criteria, explicit exclusions, assumptions, proposed timeline, and proposed budget. Approving locks an immutable baseline (`v1`).
- **Scope Creep Detection ("New Client Request")**: Compare new spoken/typed client asks against the approved baseline. Classifies every aspect as *Already Included*, *Outside Original Scope*, *Modification to Scope*, or *Needs Clarification*, and generates an editable Change Request.
- **Indian-Language Voice Output**: DhVaani 0.5 FastAPI worker with optional voice-cloning consent, plus browser `SpeechSynthesis` fallback.
- **Zero-Secret Demo Mode**: Starts out-of-the-box without paid API keys or downloaded models. Automatically falls back to deterministic demo responses when local AI/speech services are offline.

## Architecture

```
bolobrief/
├── client/                 # React 19 + Vite + Tailwind CSS v4
├── server/                 # Node.js + Express + node:sqlite (SQLite)
├── services/
│   ├── shared/             # Audio conversion & validation helpers
│   ├── stt/                # FastAPI worker for SraVaani 1.0 (port 8001)
│   └── tts/                # FastAPI worker for DhVaani 0.5 (port 8002)
├── docker-compose.yml      # Multi-container setup (Demo Mode ready)
└── start.sh                # Native macOS development startup script
```

## Quick Start (Docker — Zero Secrets Required)

```bash
docker compose up --build
```

Open `http://localhost:5173`. The app starts with a seeded demo project (**ShopKart E-Commerce Platform**) and runs in Demo Mode if local AI models are not running.

## Native macOS Startup (With Local AI & Speech Models)

### Prerequisites
- Node.js 20+ (tested on v26.13.1)
- [Ollama](https://ollama.com/) with `qwen3.5:9b` (`ollama pull qwen3.5:9b`)
- Optional: Python 3.11+ virtual environments for SraVaani 1.0 (`~/Projects/indic-speech/sravaani/.venv`) and DhVaani 0.5 (`~/Projects/indic-speech/dhvaani/.venv` + `~/Models/DhVaani-0.5`)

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
cd server && npm test
```

## Privacy & Security

- All project data is stored locally in SQLite (`server/data/bolobrief.db`).
- Uploaded audio files are deleted immediately after transcription.
- No user audio is ever sent to cloud APIs.
- Delete all local project data anytime from **Settings → Delete All Local Project Data**.
