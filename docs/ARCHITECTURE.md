# BoloBrief — System Architecture

> **Verification note:** This document reflects the actual codebase, configuration files, and services inspected in the repository. Planned capabilities from [docs/01_Phase_by_Phase_Roadmap.md](./01_Phase_by_Phase_Roadmap.md) and [docs/IMPLEMENTATION_STATUS.md](./IMPLEMENTATION_STATUS.md) are explicitly separated from implemented functionality.

---

## 1. System Overview & Architecture Diagram

BoloBrief is a voice-first project requirements, scope baseline, and change-detection application built as a multi-service local-first web stack with optional cloud fallbacks (Groq) and a deterministic demo mode.

### High-Level Components

- **Frontend (`client/`):** React 19 + Vite 6 + Tailwind CSS v4 single-page application (SPA) running on port `5173`, proxying `/api` requests to the backend.
- **Backend (`server/`):** Node.js (`>=20`, `node:sqlite` built-in) + Express 4 REST API running on port `3001`. Orchestrates SQLite persistence, audio upload handling, LLM prompting (via LangChain), STT/TTS proxying, and demo mode fallbacks.
- **STT Microservice (`services/stt/`):** Python 3.12 + FastAPI + Uvicorn service on port `8001` wrapping `faster-whisper` (default) and `ARTPARK-IISc/SraVaani-1.0`.
- **TTS Microservice (`services/tts/`):** Python 3.12 + FastAPI + Uvicorn service on port `8002` wrapping Microsoft `edge-tts` (default) and `ARTPARK-IISc/DhVaani-0.5` (with optional voice cloning).
- **LLM Runtime:** Local Ollama (`http://localhost:11434`, default model `qwen3.5:9b`) or Groq Cloud API (`https://api.groq.com/openai/v1`, default model `llama-3.3-70b-versatile`).

### Architecture Diagram

```mermaid
flowchart TB
    subgraph Browser["Browser (React 19 + Vite :5173)"]
        UI["Pages & Components\n(Dashboard, NewProject, ProjectView,\nScopeView, ChangeRequest, Settings)"]
        Rec["useAudioRecorder\n(MediaRecorder API -> audio/webm)"]
        WebSpeech["Web Speech API\n(Browser TTS fallback)"]
    end

    subgraph Backend["Express Backend (Node.js :3001)"]
        API["Express Routers\n(/api/projects, /api/transcribe,\n/api/tts, /api/settings, /api/health)"]
        Orch["ai-orchestrator.js\n(Demo mode & health cache)"]
        LLM["llm.js (LangChain)\nChatOllama / ChatGroq"]
        STTCli["stt-client.js"]
        TTSCli["tts-client.js"]
        Demo["demo.js\n(Deterministic responses)"]
        DB[("SQLite WAL\nserver/data/bolobrief.db")]
        Uploads["server/uploads/\n(Temp STT & voice-ref WAVs)"]
    end

    subgraph AI["AI Runtimes & Services"]
        Ollama["Ollama (:11434)\nqwen3.5:9b"]
        Groq["Groq Cloud API\nllama-3.3-70b-versatile\nwhisper-large-v3-turbo"]
        STT["STT FastAPI (:8001)\nfaster-whisper (small, int8)\n/ ARTPARK-IISc/SraVaani-1.0"]
        TTS["TTS FastAPI (:8002)\nedge-tts (default)\n/ ARTPARK-IISc/DhVaani-0.5"]
    end

    UI -->|"/api/* (Vite proxy)"| API
    Rec -->|"FormData audio/webm"| API
    UI -.->|"ttsProvider=browser/auto"| WebSpeech

    API --> Orch
    API --> DB
    API --> Uploads
    Orch --> LLM
    Orch --> STTCli
    Orch --> TTSCli
    Orch --> Demo

    LLM -->|"LLM_PROVIDER=local"| Ollama
    LLM -->|"LLM_PROVIDER=groq"| Groq
    STTCli -->|"STT_PROVIDER=local"| STT
    STTCli -->|"STT_PROVIDER=groq"| Groq
    TTSCli -->|"POST /synthesize"| TTS
```

---

## 2. Frontend Structure, Components, Routing & State Management

**Root:** `client/` (`client/package.json`)  
**Stack:** React `^19.0.0`, React Router DOM `^7.1.0`, Vite `^6.0.0`, Tailwind CSS `^4.0.0`, `lucide-react` `^0.460.0`.

### Routing (`client/src/App.jsx`)

All routes are wrapped in `AppShell` (`client/src/components/layout/AppShell.jsx`), which provides the `Sidebar`, `DemoModeBanner`, and `CommandPalette` (`Cmd+K` / `Ctrl+K`).

| Path | Page Component | Purpose |
|---|---|---|
| `/` | `client/src/pages/Dashboard.jsx` | Project ledger listing, status overview, quick navigation |
| `/projects/new` | `client/src/pages/NewProject.jsx` | Voice recording / text intake, STT transcription, transcript review, project creation |
| `/projects/:id` | `client/src/pages/ProjectView.jsx` | Multi-turn clarification conversation, extracted requirements list, scope generation trigger |
| `/projects/:id/scope` | `client/src/pages/ScopeView.jsx` | View/edit draft scope, approve immutable baseline, view version history |
| `/projects/:id/changes/new` | `client/src/pages/ChangeRequest.jsx` | Submit new client request, view scope-creep analysis, approve/reject change request |
| `/settings` | `client/src/pages/Settings.jsx` | Language preference, TTS provider selection, voice-cloning reference upload, demo mode toggle, service health, data clear |

### Directory Structure (`client/src/`)

- **API Layer (`client/src/api/`):**
  - `client.js`: Fetch wrapper rooted at `/api` (handles JSON, `FormData`, and `audio/*` Blob responses).
  - `projects.js`, `conversations.js`, `scope.js`, `changes.js`, `settings.js`: Domain-specific API functions.
- **State Management (`client/src/contexts/` & `client/src/hooks/`):**
  - `AppContext.jsx`: Global React Context storing `language` (default `'en-IN'`), `ttsProvider` (`'auto'`), `demoMode`, `demoBannerDismissed`, `serviceStatus` (`{ ollama, stt, tts }`), and `loadingSettings`. Syncs with `GET /api/settings` and `PUT /api/settings`.
  - `useProjects.js`: Local hook managing project list fetch, creation, and deletion.
  - `useAudioRecorder.js`: Manages `MediaRecorder` (`audio/webm;codecs=opus` fallback to `audio/webm`), `AudioContext` `AnalyserNode` for live `audioLevel`, recording timer, and `Blob` URL lifecycle.
  - `useTheme.js`: Persists light/dark mode in `localStorage` (`bolobrief_theme`) and toggles `.dark` on `document.documentElement`.
- **UI Components (`client/src/components/`):**
  - `common/`: `Badge`, `Button`, `Card`, `CommandPalette`, `DemoModeBanner`, `EmptyState`, `LanguageSelector` (`en-IN`, `kn-IN`, `hi-IN`, `ta-IN`, `te-IN`, `mr-IN`, `auto`), `LoadingSpinner`, `ThemeToggle`.
  - `voice/`: `MicrophoneButton`, `WaveformDisplay`, `TranscriptEditor`, `AudioPlayer`.
  - `conversation/`: `ConversationView`.
  - `project/`: `ProjectCard`, `StatusBadge`.
  - `changes/`: `ChangeAnalysis`, `ChangeRequestCard`, `ClassificationBadge`.
  - `layout/`: `AppShell`, `Sidebar`.
- **Utilities (`client/src/utils/`):**
  - `voiceSupport.js`: Web Speech API (`window.speechSynthesis`) voice discovery and Indian-locale matching (`INDIAN_LOCALE_FALLBACKS`).

---

## 3. Backend Structure, API Endpoints & Middleware

**Root:** `server/` (`server/package.json`)  
**Entry Point:** `server/src/index.js` (exports `createApp()` and starts HTTP server when executed directly).

### Middleware (`server/src/index.js`, `server/src/middleware/`)

1. `cors(...)` — Origin allowlist configured via `CORS_ORIGIN` (defaults to `http://localhost:5173,http://127.0.0.1:5173`; allows requests without an `Origin` header such as Vite proxy/curl).
2. `express.json({ limit: '10mb' })` — JSON body parser.
3. `multer` — Configured with shared `audioFileFilter` (`server/src/utils/audioUpload.js`) in `transcription.js` (`MAX_UPLOAD_SIZE`, default 25 MB) and `settings.js` (10 MB limit).
4. `validateBody(rules)` and `requireParam(...params)` (`server/src/middleware/validate.js`) — Lightweight request validation returning `400 VALIDATION_ERROR` or `400 MISSING_PARAM`.
5. `createRateLimiter` (`server/src/middleware/rateLimit.js`) — Configurable in-memory fixed-window rate limiter on `/api` (`RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX`) returning `429 RATE_LIMITED` and `X-RateLimit-*` headers.
6. `errorHandler` (`server/src/middleware/errorHandler.js`) — Global Express error handler returning `{ error: { message, code, details? } }`.

*Note:* Static `/uploads` hosting is intentionally disabled so persisted voice-reference recordings are never exposed over HTTP.

### API Endpoints

#### System & Privacy (`server/src/index.js`)
- `GET /api/health` — Forces service health refresh (`refreshServiceStatus(true)`) and returns `{ status: "ok", services: { ollama, stt, tts }, details: { llm, stt, tts }, demo_mode }`, where each `details` entry includes `{ available, provider, model, mode }` (`mode`: `'local' | 'external' | 'demo' | 'browser-fallback'`).
- `DELETE /api/data` — Requires explicit confirmation (`X-Confirm-Delete: DELETE_ALL_DATA` header or `{ confirm: "DELETE_ALL_DATA" }` body; returns `400 CONFIRMATION_REQUIRED` otherwise). Deletes all `projects` (cascading), removes any saved `voice_reference_path` file on disk, and resets `user_preferences` voice-cloning fields.

#### Projects (`server/src/routes/projects.js`)
- `GET /api/projects` — Lists all projects with `requirement_count`, `change_count`, `latest_scope_status`, and `latest_scope_version`.
- `POST /api/projects` — Creates a project (`name` required, `description`, `language` default `'en-IN'`). Returns `201`.
- `GET /api/projects/:id` — Returns `{ project, conversations, messages, requirements, scope_versions, change_requests }`.
- `GET /api/projects/:id/export` — Exports the complete project bundle (`project`, `conversations`, `messages`, `requirements`, `scope_versions`, `change_requests`, `investigations`, `review_responses`) as a downloadable JSON attachment.
- `PUT /api/projects/:id` — Updates `name`, `description`, `language`, `status`.
- `PATCH /api/projects/:projectId/requirements/:reqId` — Updates a requirement's `provenance` (`confirmed`, `inferred`, `assumed`, `client-approved`), `status`, `priority`, or `description`.
- `DELETE /api/projects/:id` — Deletes project and cascades.

#### Transcription (`server/src/routes/transcription.js`)
- `POST /api/transcribe` and `POST /api/stt/transcribe` — Accepts `multipart/form-data` with field `audio` (max 25 MB), optional `language` (default `'en-IN'`), and optional `context` (`'initial'` | `'change_request'`).

**Example Response (`200 OK`):**
```json
{
  "text": "Hi, I need an e-commerce website...",
  "language": "en-IN",
  "confidence": 0.92,
  "demo": false
}
```

#### Conversations & Requirement Extraction (`server/src/routes/conversations.js`)
- `GET /api/projects/:projectId/conversations` — Returns `{ conversations, messages, requirements }`.
- `POST /api/projects/:projectId/conversations` — Accepts `{ message, language, type }`. On the first message in a conversation, runs initial requirement extraction (`buildExtractionPrompt`); on subsequent messages, runs clarification (`buildClarificationPrompt`). Persists user/assistant messages and extracted `requirements`.
- `GET /api/projects/:projectId/conversations/:id` — Returns `{ conversation, messages }`.

**Example `POST /api/projects/:projectId/conversations` Request & Response:**
```json
// Request
{
  "message": "I need an e-commerce website with UPI payments. Budget 2.5 lakhs.",
  "language": "en-IN"
}
```
```json
// Response (200 OK)
{
  "conversation_id": "uuid",
  "userMessage": { "id": "uuid", "role": "user", "content": "...", "language": "en-IN" },
  "assistantMessage": { "id": "uuid", "role": "assistant", "content": "How many products...", "language": "en-IN" },
  "extracted": { "project_name": "...", "features": [...], "constraints": {...} },
  "requirements": [...],
  "project": { "id": "uuid", "status": "clarifying", "..." : "..." },
  "ready_for_scope": false,
  "demo": false
}
```

#### Scope (`server/src/routes/scope.js`)
- `GET /api/projects/:projectId/scope` — Returns latest `scope_versions` row (`{ scope }` or `{ scope: null }`).
- `GET /api/projects/:projectId/scope/versions` — Returns all `{ versions }` ordered by `version DESC`.
- `POST /api/projects/:projectId/scope/generate` and `POST /api/projects/:projectId/scope/regenerate` — Generates a new `draft` scope version using `buildScopePrompt` (or demo fallback). Returns `201`.
- `PUT /api/projects/:projectId/scope` and `PUT /api/projects/:projectId/scope/:versionId` — Updates a `draft` scope's JSON `content`. Rejects `approved` scopes with `400 IMMUTABLE_SCOPE`.
- `POST /api/projects/:projectId/scope/approve` and `POST /api/projects/:projectId/scope/:versionId/approve` — Marks any previously `approved` version as `superseded`, sets target version to `approved` with `approved_at`, and updates project status to `'approved'`.

#### Change Requests (`server/src/routes/changes.js`)
- `GET /api/projects/:projectId/changes` — Lists all `change_requests` for the project.
- `POST /api/projects/:projectId/changes/analyze` — Accepts `{ text }` or `{ description }`. Requires an explicitly `approved` scope baseline (`400 NO_APPROVED_BASELINE` otherwise). Compares against the latest `approved` scope using `buildComparisonPrompt` + `ComparisonSchema`, and persists a `pending` `change_requests` record with `baseline_scope_version_id`. Returns `201`.
- `POST /api/projects/:projectId/changes/:changeId/approve` — Transactional (`BEGIN IMMEDIATE`) approval. Rejects `409 ALREADY_PROCESSED` if not pending and `409 BASELINE_CONFLICT` if the baseline moved since analysis. Incorporates `new_requirements`, `deliverables`, `technical_dependencies`, `assumptions`, `change_log`, and `revision_metadata` into a new `approved` `scope_versions` snapshot (with `parent_version_id`, `change_request_id`, `approved_by`), superseding the prior version.
- `POST /api/projects/:projectId/changes/:changeId/reject` — Sets change request status to `'rejected'` with `decided_at`.

#### Text-to-Speech (`server/src/routes/tts.js`)
- `GET /api/tts/status` — Queries the TTS service `/health` endpoint via `ttsClient.getStatus()` and returns `{ available: boolean, provider: string, model?: string }` (e.g., `'unavailable'` when offline).
- `POST /api/tts/synthesize` — Accepts `{ text, language, reference_audio, reference_text }`. If `reference_audio` is omitted and `user_preferences.voice_consent` is enabled with a saved reference file, reads the file as base64. Returns binary audio (`audio/wav` or `audio/mpeg`) or `503 TTS_UNAVAILABLE`.

#### Settings (`server/src/routes/settings.js`)
- `GET /api/settings` — Returns `{ preferences, services, demo_active }`.
- `PUT /api/settings` — Updates `language`, `tts_provider`, `voice_consent`, `demo_mode`, `voice_reference_text`.
- `POST /api/settings/voice-reference` — Accepts `multipart/form-data` (`audio`, `transcript`, `consent`). Requires explicit `consent` (`'true'`/`'1'`/`true`). Saves audio to `uploads/voice-ref-<timestamp>.<ext>` and updates `user_preferences`.

---

## 4. Speech-to-Text (STT) Integration & Runtime

STT is routed by `server/src/services/stt-client.js` based on `STT_PROVIDER` (falling back to `LLM_PROVIDER`, default `'local'`):

1. **Local FastAPI Service (`services/stt/app.py`, port `8001`):**
   - **Default Backend (`STT_BACKEND=faster-whisper`):** Uses `faster-whisper` (`WhisperModel`) with `WHISPER_MODEL=small`, `WHISPER_COMPUTE_TYPE=int8` on `DEVICE=cpu`, `beam_size=1`, and Silero VAD (`vad_filter=True`, `min_silence_duration_ms=400`).
   - **Configurable / Fallback Backend (`STT_BACKEND=sravaani`):** Uses `transformers.AutoModel.from_pretrained("ARTPARK-IISc/SraVaani-1.0", trust_remote_code=True, token=True)`. Also serves as an automatic fallback if `faster-whisper` fails to load.
   - **Lazy Loading & Unloading:** Model loads thread-safely on the first `/transcribe` request (unless `PRELOAD_MODEL=true`) and can be unloaded via `GET /unload`.
   - **Audio Preprocessing:** `services/shared/audio_utils.py` (`convert_to_wav`) normalizes incoming `.wav`, `.webm`, `.mp3`, `.ogg`, `.flac`, `.m4a` files to 16 kHz mono WAV using `torchaudio` (with `soundfile` fallback).
2. **Groq Cloud Whisper (`STT_PROVIDER=groq`):**
   - Sends `multipart/form-data` directly from `stt-client.js` to `POST https://api.groq.com/openai/v1/audio/transcriptions` using model `whisper-large-v3-turbo` (`GROQ_STT_MODEL`) and `response_format=verbose_json`.
   - Maps app locales (`en-IN`, `kn-IN`, `hi-IN`, `ta-IN`, `te-IN`, `mr-IN`, etc.) to Whisper ISO-639-1 codes (`toWhisperLanguage`).

---

## 5. Text-to-Speech (TTS) Integration & Runtime

TTS operates across two layers:

1. **Frontend Playback (`client/src/components/voice/AudioPlayer.jsx` & `client/src/utils/voiceSupport.js`):**
   - Honors `ttsProvider` from `AppContext`:
     - `'none'`: Hides the audio player.
     - `'browser'`: Uses `window.speechSynthesis` directly.
     - `'auto'` (default): First checks `window.speechSynthesis` for a matching Indian-locale voice (`findBrowserVoice`). If found, plays natively in the browser; otherwise calls `POST /api/tts/synthesize`. If the backend returns an error, falls back to any available browser `speechSynthesis` voice.
2. **Backend & Python Microservice (`services/tts/app.py`, port `8002`):**
   - **Default Backend (`TTS_BACKEND=auto` or `edge`):** When no `reference_audio` is provided, `services/tts/app.py` synthesizes speech via `edge-tts` (`audio/mpeg`) using mapped Microsoft Neural voices:
     - `en-IN`: `en-IN-NeerjaNeural`
     - `kn-IN`: `kn-IN-SapnaNeural`
     - `hi-IN`: `hi-IN-SwaraNeural`
     - `ta-IN`: `ta-IN-PallaviNeural`
     - `te-IN`: `te-IN-ShrutiNeural`
     - `mr-IN`: `mr-IN-AarohiNeural`
     - Also maps `bn-IN`, `gu-IN`, `ml-IN`, `pa-IN`.
   - **DhVaani Voice Cloning (`ARTPARK-IISc/DhVaani-0.5`):** Loaded lazily via `transformers.AutoModel.from_pretrained(MODEL_PATH, trust_remote_code=True, token=True)` when `TTS_BACKEND=dhvaani`, when `reference_audio` is supplied, or when `edge-tts` fails in `auto` mode. Requires a reference `.wav` (from request base64, `DEFAULT_REFERENCE_WAV`, or `services/tts/reference/*.wav`) and outputs 24 kHz `audio/wav` (`num_steps=16`, `guidance_scale=3.0`). Exposes `POST /synthesize`, `POST /synthesize_to_file`, `GET /health`, and `GET /unload`.

---

## 6. Ollama / Qwen & LLM Integration

LLM orchestration is handled by `server/src/services/ai-orchestrator.js` and `server/src/services/llm.js` using LangChain (`@langchain/core`, `@langchain/ollama`, `@langchain/groq`):

- **Local Ollama (`LLM_PROVIDER=local`, default):**
  - Uses `ChatOllama` pointed at `OLLAMA_URL` (`http://localhost:11434`), default model `qwen3.5:9b` (`OLLAMA_MODEL`), temperature `0.2`, timeout `120000` ms (`OLLAMA_TIMEOUT_MS`), and `format: 'json'` when `jsonMode` is true.
  - Health check (`llm.isAvailable()`) queries `GET ${OLLAMA_URL}/api/tags` (5s timeout) and checks if any installed model matches `OLLAMA_MODEL` or its base name (`qwen3.5`).
  - *Note:* `server/src/services/ollama.js` contains an older direct-`fetch` Ollama client (`POST /api/chat`) that is currently unused by the orchestrator.
- **Groq Cloud (`LLM_PROVIDER=groq`):**
  - Uses `ChatGroq` with `GROQ_API_KEY`, default model `llama-3.3-70b-versatile` (`GROQ_MODEL`), timeout `60000` ms (`GROQ_TIMEOUT_MS`), and `response_format: { type: 'json_object' }`.
- **Prompt Templates (`server/src/prompts/`):**
  - `extraction.js` (`buildExtractionPrompt`): Extracts `project_name`, `objectives`, `features`, `constraints`, `missing_info`, and one `follow_up_question` in the target language.
  - `clarification.js` (`buildClarificationPrompt`): Multi-turn follow-up generating `question`, `new_requirements`, `topics_covered`, `topics_remaining`, and `ready_for_scope`.
  - `scope.js` (`buildScopePrompt`): Generates full scope JSON (`project_overview`, `objectives`, `functional_requirements`, `deliverables`, `exclusions`, `assumptions`, `technical_dependencies`, `timeline`, `budget`, `acceptance_criteria`, `pending_questions`).
  - `comparison.js` (`buildComparisonPrompt`): Compares new requests against the baseline scope, classifying items as `already_included`, `outside_scope`, `modification`, or `needs_clarification`, and drafting `change_request`.
- **JSON Retry & Zod Validation:** `callLLMWithRetry` (`ai-orchestrator.js`) validates parsed JSON against Zod schemas (`server/src/schemas/aiSchemas.js`: `ExtractionSchema`, `ClarificationSchema`, `ScopeSchema`, `ComparisonSchema`) and automatically retries once with the validation error if the model returns invalid JSON, empty content, or a schema mismatch.
- **Critical Value Detection:** `detectCriticalValues` (`server/src/utils/criticalValues.js`) extracts budget, deadline, and quantity candidates from transcripts and returns them alongside extracted requirements.

---

## 7. Database Schema, Relationships & Persistence

**Engine:** SQLite via Node.js built-in `node:sqlite` (`DatabaseSync`) in `server/src/db/schema.js`.  
**File:** `DB_PATH` (default `./data/bolobrief.db`, resolved relative to `server/`).  
**Pragmas:** `PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;`.

### Entity-Relationship Diagram

```mermaid
erDiagram
    projects ||--o{ conversations : "has"
    projects ||--o{ requirements : "has"
    projects ||--o{ scope_versions : "has"
    projects ||--o{ change_requests : "has"
    conversations ||--o{ messages : "contains"
    messages ||--o{ requirements : "source_message_id"
    scope_versions ||--o{ change_requests : "scope_version_id"

    projects {
        TEXT id PK
        TEXT name
        TEXT description
        TEXT language
        TEXT status "draft|clarifying|scoped|approved|changed"
        TEXT created_at
        TEXT updated_at
    }
    conversations {
        TEXT id PK
        TEXT project_id FK
        TEXT type "initial|clarification|change_request"
        TEXT created_at
    }
    messages {
        TEXT id PK
        TEXT conversation_id FK
        TEXT role "user|assistant|system"
        TEXT content
        TEXT audio_url
        TEXT language
        TEXT created_at
    }
    requirements {
        TEXT id PK
        TEXT project_id FK
        TEXT category
        TEXT description
        TEXT priority
        TEXT status
        TEXT source_message_id FK
        TEXT created_at
    }
    scope_versions {
        TEXT id PK
        TEXT project_id FK
        INTEGER version "UNIQUE(project_id, version)"
        TEXT content "JSON"
        TEXT status "draft|approved|superseded"
        TEXT approved_at
        TEXT created_at
    }
    change_requests {
        TEXT id PK
        TEXT project_id FK
        TEXT scope_version_id FK
        TEXT original_text
        TEXT analysis "JSON"
        TEXT change_document "JSON"
        TEXT status "pending|approved|rejected"
        TEXT created_at
    }
    user_preferences {
        TEXT id PK "default"
        TEXT language
        TEXT tts_provider
        TEXT voice_reference_path
        TEXT voice_reference_text
        INTEGER voice_consent
        INTEGER demo_mode
        TEXT created_at
        TEXT updated_at
    }
```

### Seeding (`server/src/db/seed.js`)
Running `node src/db/seed.js` (or starting the server with `SEED_DEMO=true` when `projects` is empty) seeds one complete demo project (`ShopKart E-Commerce Platform`) with an initial conversation, 10 requirements, an approved v1 scope, and 1 pending change request.

---

## 8. Audio Upload, Processing & Storage Flow

1. **Browser Capture:** `useAudioRecorder.js` captures microphone input via `navigator.mediaDevices.getUserMedia({ audio: true })` and `MediaRecorder` (`audio/webm;codecs=opus` or `audio/webm`), producing an in-memory `Blob`.
2. **Upload to Backend:** `transcribeAudio()` (`client/src/api/conversations.js`) posts `FormData` (`audio` as `recording.webm`, `language`, `context`) to `POST /api/stt/transcribe`.
3. **Backend Temporary Storage (`server/src/routes/transcription.js`):**
   - `multer.diskStorage` writes the file to `config.uploadDir` (`./uploads/stt-<uuid>.<ext>`), enforcing a 25 MB limit and audio extension/MIME whitelist.
   - `sttClient.transcribe(filePath, language)` reads the file into a `Buffer` and forwards it to either Groq Whisper or the local STT FastAPI service.
   - In the `finally` block, `unlinkSync(filePath)` **immediately deletes** the temporary uploaded recording from `server/uploads/`.
4. **STT Service Processing (`services/stt/app.py`):**
   - Writes the uploaded bytes to a system temp file, converts to 16 kHz mono WAV via `convert_to_wav()` (`torchaudio` / `soundfile`), runs inference, and unlinks both temp files in `finally`.
5. **Persistent Voice Reference Storage (`server/src/routes/settings.js`):**
   - `POST /api/settings/voice-reference` saves user-consented reference recordings to `uploads/voice-ref-<timestamp>.<ext>` (max 10 MB), deletes any prior reference file, and stores the path + transcript in `user_preferences`.

---

## 9. Docker Configuration & Service Dependencies

Defined in `docker-compose.yml`, `client/Dockerfile`, `server/Dockerfile`, `services/stt/Dockerfile`, and `services/tts/Dockerfile`:

| Service | Image / Base | Port | Profile | Volumes / Notes |
|---|---|---|---|---|
| `client` | `node:22-alpine` | `5173:5173` | default | Mounts `./client/src:/app/src`; `VITE_API_URL=http://backend:3001`; depends on `backend` |
| `backend` | `node:24-alpine` | `3001:3001` | default | Runs `node src/db/seed.js` during image build; mounts `backend-data:/app/data` and `backend-uploads:/app/uploads` |
| `stt` | `python:3.12-slim` | `8001:8001` | `with-models` | Installs `libsndfile1`, `ffmpeg`, `requirements.txt`; 8 GB memory limit; `MODEL_PATH=ARTPARK-IISc/SraVaani-1.0` |
| `tts` | `python:3.12-slim` | `8002:8002` | `with-models` | Installs `libsndfile1`, `ffmpeg`, `requirements.txt`; 8 GB memory limit; `MODEL_PATH=ARTPARK-IISc/DhVaani-0.5` |

- **Default Startup (`docker compose up`):** Starts only `client` and `backend`. `backend` sets `OLLAMA_URL=http://host.docker.internal:11434`, `STT_URL=${STT_URL:-http://stt:8001}`, and `TTS_URL=${TTS_URL:-http://tts:8002}`. Because `stt` and `tts` are under `profiles: ["with-models"]`, default `docker compose up` leaves `stt` and `tts` DNS names unresolvable unless `--profile with-models` is enabled or `STT_URL`/`TTS_URL` are overridden; when unreachable under `DEMO_MODE=auto`, `backend` automatically enters demo mode.
- **Native macOS Startup (`start.sh`):** Checks Node.js and Ollama (`qwen3.5:9b`), seeds SQLite if missing, starts Express (`:3001`) and Vite (`:5173`), and optionally prompts to start `services/stt` and `services/tts` using local Python virtualenvs (`$HOME/Projects/indic-speech/sravaani/.venv` and `dhvaani/.venv`).

---

## 10. Environment Variables & Configuration

Loaded by `server/src/utils/config.js` (checking `server/.env`, then root `.env`, then process env) and documented in `.env.example`:

| Variable | Default | Used By | Purpose |
|---|---|---|---|
| `PORT` | `3001` | Backend | Express listen port |
| `NODE_ENV` | `development` | Backend | Controls 500 error detail exposure |
| `DB_PATH` | `./data/bolobrief.db` | Backend | SQLite database file path |
| `UPLOAD_DIR` | `./uploads` | Backend | Directory for temp STT & voice-reference uploads |
| `MAX_UPLOAD_SIZE` | `26214400` | `config.js`, `transcription.js` | Max STT audio upload size in bytes (`settings.js` still hardcodes `10 MB` for voice-ref; `services/stt/app.py` hardcodes `25 MB`) |
| `LLM_PROVIDER` | `local` | Backend | `'local'` (Ollama) or `'groq'` |
| `OLLAMA_URL` | `http://localhost:11434` | Backend | Ollama server URL |
| `OLLAMA_MODEL` | `qwen3.5:9b` | Backend | Ollama model name |
| `OLLAMA_TIMEOUT_MS` | `120000` | Backend | LLM request timeout |
| `GROQ_API_KEY` | `""` | Backend | Groq API key (when `LLM_PROVIDER=groq` or `STT_PROVIDER=groq`) |
| `GROQ_URL` | `https://api.groq.com/openai/v1` | Backend | Groq OpenAI-compatible base URL |
| `GROQ_MODEL` | `llama-3.3-70b-versatile` | Backend | Groq LLM model |
| `GROQ_STT_MODEL` | `whisper-large-v3-turbo` | Backend | Groq Whisper model |
| `GROQ_TIMEOUT_MS` | `60000` | Backend | Groq request timeout |
| `STT_PROVIDER` | `local` | Backend | `'local'` or `'groq'` (independent of `LLM_PROVIDER`) |
| `STT_URL` | `http://localhost:8001` | Backend | Local STT FastAPI URL |
| `STT_TIMEOUT_MS` | `60000` | Backend | STT request timeout |
| `TTS_URL` | `http://localhost:8002` | Backend | Local TTS FastAPI URL |
| `TTS_TIMEOUT_MS` | `60000` | Backend | TTS request timeout |
| `DEMO_MODE` | `auto` | Backend | `'auto'`, `'on'`, or `'off'` |
| `SEED_DEMO` | unset | Backend | `'true'` seeds demo project on startup if DB is empty |
| `VITE_API_URL` | `http://localhost:3001` | Client | Vite `/api` proxy target |
| `STT_BACKEND` | `faster-whisper` | `services/stt` | `'faster-whisper'` or `'sravaani'` |
| `WHISPER_MODEL` / `WHISPER_COMPUTE_TYPE` | `small` / `int8` | `services/stt` | `faster-whisper` model & quantization |
| `TTS_BACKEND` | `auto` | `services/tts` | `'auto'`, `'edge'`, or `'dhvaani'` |
| `MODEL_PATH` | `ARTPARK-IISc/SraVaani-1.0` / `DhVaani-0.5` | `services/stt`, `services/tts` | HuggingFace ID or local model directory |
| `DEVICE` | `cpu` | `services/stt`, `services/tts` | PyTorch device (`cpu`, `cuda`, `mps`) |
| `PRELOAD_MODEL` | `false` | `services/stt` | Preload STT model at startup |

---

## 11. Error Handling, Fallbacks & Demo Mode

- **Three-State Demo Mode (`DEMO_MODE=auto | on | off` + DB `user_preferences.demo_mode`):**
  - When `DEMO_MODE=on` or `user_preferences.demo_mode=1`, `isDemoModeForced()` returns `true` and all STT and LLM endpoints return deterministic responses from `server/src/services/demo.js` (with simulated 2.2s–3.5s delays).
  - When `DEMO_MODE=auto` (default), `ai-orchestrator.js` caches service health for 15 seconds (`refreshServiceStatus`). If Ollama/Groq is unreachable (`!status.ollama`), LLM routes automatically fall back to `demo.js`; if STT is unreachable (`!status.stt`), transcription routes fall back to `demo.js`.
- **TTS Fallback Chain:** Browser `window.speechSynthesis` (exact Indian locale match in `'auto'` mode) -> `POST /api/tts/synthesize` (`edge-tts` -> `DhVaani-0.5`) -> generic browser `speechSynthesis` fallback -> inline `'TTS offline'` UI state.
- **LLM Error Handling:** `callLLMWithRetry` retries once on malformed JSON or empty responses. If still failing, routes return `502 LLM_ERROR`.
- **Global Express Error Handler:** Returns structured `{ error: { message, code } }`, hiding internal stack/details when `NODE_ENV !== 'development'`.

---

## 12. Security, Privacy & Known Limitations

### Implemented Privacy Controls
- **Ephemeral STT Audio:** Uploaded recordings in `POST /api/transcribe` are deleted immediately after transcription (`unlinkSync(filePath)` in `finally`).
- **Voice Cloning Consent:** `POST /api/settings/voice-reference` rejects uploads without explicit `consent === true` (`400 CONSENT_REQUIRED`).
- **Full Local Data Wipe:** `DELETE /api/data` clears all projects and cascaded records from SQLite.

### Known Gaps, Mismatches & Limitations
1. **No Authentication / Multi-Tenancy:** All API endpoints and `user_preferences` (`id = 'default'`) are single-tenant without authentication.
2. **Docker Compose `STT_URL` / `TTS_URL` Profile Mismatch:** `docker-compose.yml` defaults `STT_URL` to `http://stt:8001` and `TTS_URL` to `http://tts:8002`, even though `stt` and `tts` are in the `with-models` profile and do not start during default `docker compose up`.
3. **Superseded Scope Mutability:** `PUT /api/projects/:projectId/scope/:versionId` in `server/src/routes/scope.js` only blocks `status === 'approved'`, not `status === 'superseded'`.
4. **Hardcoded Upload Limits in Voice-Ref & Python STT:** `server/src/routes/settings.js` hardcodes `10 * 1024 * 1024` for voice-reference uploads and `services/stt/app.py` hardcodes `MAX_FILE_SIZE = 25 * 1024 * 1024` rather than reading `MAX_UPLOAD_SIZE`.
5. **Silent Demo Fallback in `DEMO_MODE=auto`:** When `DEMO_MODE=auto` and Ollama or STT goes offline, `ai-orchestrator.js` falls back to `demo.js` (`200 OK` with `demo: true`) rather than failing unless `DEMO_MODE=off` is set.
6. **Legacy Unused `ollama.js`:** `server/src/services/ollama.js` is superseded by `server/src/services/llm.js` but remains in the repository.
7. **Automated Test Coverage:** `server/tests/api.test.js`, `server/tests/phase2.test.js`, `server/tests/phase3.test.js`, and `server/tests/stt-client.test.js` (15 tests total) cover demo-mode workflows, Zod schemas, baseline conflict guards, security guards, and STT helpers, but there are no automated frontend tests or live-model integration tests.

---

## Implemented vs. Planned Functionality

| Area | Implemented (Verified in Code) | Planned (Roadmap / Not Yet Implemented) |
|---|---|---|
| **Voice Intake & STT** | `MediaRecorder` capture, `/api/stt/transcribe`, `faster-whisper` / `SraVaani-1.0` / Groq Whisper, editable transcript, critical field (amount/date/quantity) confirmation in `NewProject.jsx` | Confidence/no-speech UI recovery, audio metadata/correction history |
| **Requirements & Clarification** | First-turn extraction (`features`, `constraints`), multi-turn clarification, SQLite `requirements` table, `provenance` (`confirmed`, `inferred`, `assumed`, `client-approved`) + `source_quote` + `PATCH /requirements/:reqId` | Duplicate/conflict detection, inline requirement editing/grouping/merge UI |
| **Scope Baseline** | Draft scope generation, draft editing, explicit approval, immutable `approved` versions, version history, printable PDF (`window.print()`) | Side-by-side version diff/comparison UI |
| **Change Detection** | Baseline vs. new request analysis (`400 NO_APPROVED_BASELINE` guard), 4-category classification, approve/reject workflow, transactional `409 BASELINE_CONFLICT` guard, `v(n+1)` scope creation | `CONFLICT` classification, `defer` workflow, evidence linking to exact transcript segments |
| **TTS** | Browser Web Speech API + `edge-tts` + `DhVaani-0.5` with consent-gated voice cloning | Automated audio cleanup/retention policies |
| **Technical Feasibility** | *Design specified below (not yet implemented)* | Read-only GitHub/repo indexing, file/line evidence citations |
| **Stakeholder Review** | *Not implemented* | Expiring/revocable shareable review links, attributed external comments/approvals |

---

## Planned Architecture: Phase 4 — Technical Feasibility Investigation Service (Design Only)

> **Status:** Design specification only (not yet implemented).

### Goals & Security Boundaries
- **Read-only repository access:** Connect via read-only GitHub REST/GraphQL API (fine-grained PAT or GitHub App with `contents:read` only) or a read-only shallow archive/clone in an isolated temp directory.
- **Zero code execution:** Never run `npm install`, `pip install`, build scripts, or arbitrary repository code. Perform static text/AST/manifest inspection only.
- **Evidence-first output:** Every technical claim must cite exact `file_path` and `start_line`–`end_line` snippets, and separate **verified findings** (observed in files/manifests) from **AI assumptions** (inferred effort, runtime behavior, or missing context).

### Proposed Module Layout (Preserving Existing Structure)
- `server/src/services/feasibility/repo-reader.js` — Read-only adapter (`fetchTree`, `readFileSlice`, `searchCode`) supporting GitHub API or local read-only snapshot.
- `server/src/services/feasibility/manifest-analyzer.js` — Static parser for `package.json`, `requirements.txt`, `Dockerfile`, and `docker-compose.yml` to identify dependencies and runtime constraints.
- `server/src/services/feasibility/investigator.js` — Orchestrates keyword/symbol search -> targeted file-slice retrieval -> Zod-validated LLM synthesis (`FeasibilityReportSchema`).
- `server/src/routes/feasibility.js` — Exposes `POST /api/projects/:projectId/feasibility/investigate` and `GET /api/projects/:projectId/feasibility`.

### Proposed Data Flow & Output Contract
```mermaid
flowchart LR
    Req["Spoken/Text Technical Question\n+ Approved Scope"] --> Inv["investigator.js"]
    Inv -->|"1. Search paths/symbols"| Reader["repo-reader.js\n(Read-Only)"]
    Inv -->|"2. Parse manifests"| Manifest["manifest-analyzer.js"]
    Reader -->|"File slices + line numbers"| Inv
    Manifest -->|"Dependencies + versions"| Inv
    Inv -->|"3. Prompt with evidence"| LLM["llm.js (Zod-validated)"]
    LLM --> Report["Feasibility Report\n{ verified_findings[], dependencies[],\nimpacts[], assumptions[], unknowns[] }"]
```
