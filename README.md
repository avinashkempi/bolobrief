# Spot the Gap

**Find what’s missing before you act.**

Speak or type what you know, then review the questions and evidence before you act. Choose **Start a review** to speak or type an account. Reopen work in **Recent reviews** or **Projects**, or pick a shortcut under **Explore use cases**.

| Start here | What you can do |
|---|---|
| Start a review | Describe the situation. Choose the suggested task or continue with general review against the outcome or standard you supply. |
| Prepare or check a quote | Turn a conversation or pasted quote into an itemised draft. Edit terms and price lines, resolve open items, then preview, print or copy the quote. |
| Check a delivery | Enter matched order and receiving rows or paste order lines. Confirm counts, units and condition, then edit the discrepancy report and supplier message. |
| Plan what to reteach | Add a lesson objective and anonymised work observations. Review the evidence behind a tentative gap and edit the activity and check for understanding. |
| Compare fictional interviews | Compare attributed excerpts in the fictional studio case. Confirm, reject or leave the link open and reopen its decision history. |

The **Projects** workspace includes client briefs, approved scope versions, change requests, feasibility checks, exports and stakeholder links. An explicit approval in the project workspace commits a baseline or change. Shared and dedicated bathroom reviews remain available through their original links. References enter through paste and manual fields. Voice intake keeps the editable transcript and labels sample transcripts and sample analysis.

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

Open `http://localhost:5173`. Offline workflows use the supplied text and local rules. Project brief demo responses and sample transcripts carry labels. For a deterministic local run, set `DEMO_MODE=on`. Seed the sample client project with `cd server && npm run seed` when running natively.

## Hosted inference

Use Node 22.13 or newer. For live reviews, copy [.env.example](.env.example) to the root `.env` and fill in a Gemini key. Add a Groq key for hosted transcription. Use `cp -n .env.example .env` to preserve an existing file. For native startup, put the keys in `server/.env` if that file already exists because it takes precedence over the root file. Docker Compose reads the root environment. Keep keys on the backend and out of version control.

```dotenv
GROQ_API_KEY_1=
GEMINI_API_KEY_1=
```

The [environment template](.env.example) lists all app settings with optional entries commented out. Add slots `_2` and `_3` when you have additional keys. The unnumbered slot is also supported for each provider.

Google Gemini handles text inference, including reviews and brief analysis. Groq Whisper handles hosted speech-to-text. Each pool skips blank and duplicate entries and tries the numbered slots before the unnumbered key. A quota response cools down the affected key and model, and the server tries the next eligible key. The other provider receives the request only once every usable primary key is on quota cooldown. An invalid credential is skipped. Missing keys, non-quota errors and timeouts do not trigger a provider switch. A pool recovers automatically when a key's cooldown expires.

Keys can share quota. Gemini limits apply at the project level, and Groq organization limits can apply across projects. Extra keys inside a shared quota do not add capacity. [Gemini rate limits](https://ai.google.dev/gemini-api/docs/rate-limits) · [Groq rate limits](https://console.groq.com/docs/rate-limits)

With a Groq key, transcription defaults to hosted mode. Set `STT_PROVIDER=local` to use the local speech worker. During quota fallback Gemini receives the recording for transcription, and Groq can receive text for review. Set `GEMINI_MODEL` to a model that accepts audio and supports structured output if you override `gemini-flash-latest`. Groq uses `whisper-large-v3-turbo` for speech and `openai/gpt-oss-120b` for text by default. Restart the backend or recreate the Compose backend after editing credentials. [Gemini audio formats and capabilities](https://ai.google.dev/gemini-api/docs/audio)

Start with `./start.sh` or `docker compose up --build`. Open Settings to check the model and mode. With `DEMO_MODE=auto`, turn off the saved demo preference for live reviews. Use `DEMO_MODE=on` for a repeatable offline demo. A health check reports eligible configuration. To verify actual inference with synthetic input, run the following from `server/` for each provider you configured.

```bash
npm run test:live -- groq
npm run test:live -- gemini
```

Each command restricts inference to the named provider, runs a synthetic extraction, and runs the ₹9,000 quote through Express with a temporary SQLite database. The command fails when the named provider has no key. The standard `npm test` uses isolated provider fixtures.

## Render backend environment

Set these on the backend service’s **Environment** page. The [configuration reference](.env.example) also covers defaults, local workers and the development proxy. [Render environment setup](https://render.com/docs/configure-environment-variables)

| Setting | What to do on Render |
|---|---|
| Gemini and Groq keys | Add a Gemini key for live reviews and a Groq key for hosted transcription. Configure both to enable quota fallback. |
| `STT_PROVIDER` | A configured Groq key selects hosted transcription by default. Use `local` with `STT_URL` if you run a separate STT worker. |
| `DB_PATH` | Keep the current database path if it already points to a persistent disk. If setting up a new disk mounted at `/var/data`, use `/var/data/bolobrief.db` to retain projects and reviews across deploys and restarts. [Render persistent disks](https://render.com/docs/disks) |
| `UPLOAD_DIR` | The default is `./uploads`. Use `/var/data/uploads` for retained voice reference files when the disk is mounted at `/var/data`. Regular transcription uploads are temporary. |
| `PORT` | Render provides `10000` by default and Express reads it. Set a custom value only if needed for your service. [Render port binding](https://render.com/docs/web-services#port-binding) |
| `NODE_ENV` | Render sets `production` at runtime for its native Node service. Set `NODE_ENV=production` explicitly if running the backend as a Docker service and it is unset. [Render default variables](https://render.com/docs/environment-variables) |
| `MAX_UPLOAD_SIZE` | Set only to change the default 25 MiB upload limit. The optional voice-reference cap is separate. |
| `CORS_ORIGIN` | Set to your frontend origin if the browser calls Render directly and that origin is outside the app’s built-in allowlist. The included Vercel rewrite forwards `/api`. |

## Native macOS startup

### Prerequisites
- Node.js `>=22.13.0`
- Optional hosted LLM credentials as described above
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

## Verification

```bash
# Backend unit, integration, security, and multilingual regression tests
(cd server && npm test)

# Optional smoke test for the configured hosted LLM and speech services
(cd server && npm run test:live)

# Frontend unit and component tests plus production build
(cd client && npm test && npm run build)

# From the repository root, with Chrome and dependencies installed
sh client/scripts/spot-the-gap-browser.sh
docker compose config --quiet
git diff --check
```

The Chrome walkthrough uses ports 3098, 5198 and 9297, a disposable database, demo speech and synthetic accounts. Set `CHROME_BIN` for a non-default Chrome or Chromium location. See the [implementation status](docs/IMPLEMENTATION_STATUS.md) for observed results and outstanding live checks.

## Privacy and data

- Client projects, shared reviews and dedicated bathroom reviews are stored in SQLite (`server/data/bolobrief.db`).
- Uploaded STT audio files are deleted immediately after transcription (`unlinkSync`).
- Reference-voice uploads require explicit consent and are never served statically over HTTP.
- API routes include configurable in-memory rate limiting (`RATE_LIMIT_MAX`, `RATE_LIMIT_WINDOW_MS`).
- Export any project as JSON (`GET /api/projects/:id/export` or **Export JSON** in the project header), or wipe all local data anytime from **Settings → Delete All Local Project Data**, which also clears shared and dedicated bathroom reviews and their request IDs.

Development guidance is shared across IDEs in [AGENTS.md](AGENTS.md). See the [phased implementation plan](docs/01_Phase_by_Phase_Roadmap.md) and [verification status](docs/IMPLEMENTATION_STATUS.md).
