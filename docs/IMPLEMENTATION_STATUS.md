# Spot the Gap — implementation status

**Updated 2026-12-12.** **Start a review** opens the shared voice or text review. **Explore use cases** offers four optional shortcuts.

## Restored homepage use cases — 2026-12-12

- **Changed areas** Reconnected the quote, delivery, lesson and fictional interview shortcuts to the existing Express handlers and React editors. The generic action still opens a blank review. The interview shortcut loads the labelled fictional case and saves decisions through the existing review endpoint.
- **Verified** The Express suite passed **45/45**, the client suite passed **6/6**, and the Vite production build and `git diff --check` passed. Chrome exercised all five entry points at 390 px and 1440 px in both themes. It checked quote totals and PDF generation, delivery reconciliation, lesson edits, fictional interview decision history, and saved review and project links.
- **Remaining checks** Browser verification used demo inference and simulated microphone input. The live checks and open accuracy questions below still apply.

## Shared gap review — 2026-12-12

- **Changed areas** The homepage, Quick Jump, intake, project wording and multilingual samples use shared terminology. The Express coordinator sends new reviews directly to the shared check. Hosted analysis validates source excerpts, and offline review checks explicit uncertainty and repeated field labels across notes and references.
- **Compatibility** Saved specialist results can still be reopened and edited. Their stored text and original links were preserved, along with project IDs, approved scope versions and stakeholder links. Earlier reviews awaiting a task choice can continue under the original review ID. Explicit legacy API requests still use their respective handlers.
- **Verified** The Express suite passed **45/45** and the client suite passed **6/6**. The Vite production build and `git diff --check` passed. Express exercised equivalent findings across six inputs with varied terminology and languages, source correction, evidence revisions, retries, follow-ups and saved records. SQLite sample seeding preserved demo labels.
- **Browser checks** Chrome at 390 px and 1440 px in both themes verified single-entry intake, attributed conflicts, answer focus, save and reopen, typed fallback when the microphone was unavailable, and an editable Hindi–English sample transcript. The walkthrough also reopened saved specialist records, approved scope history and a stakeholder link.
- **Live checks** `npm run test:live -- groq` and `npm run test:live -- gemini` both passed with the synthetic deadline conflict. Both providers cited the two source passages. The hosted tests used `openai/gpt-oss-120b` and `gemini-flash-latest` respectively.
- **Remaining checks** Offline rules use English cues for prose and compare repeated field labels literally. Accuracy on a broader set of free-form multilingual accounts, live speech and a physical microphone remain unmeasured.

The [shared review plan](01_Phase_by_Phase_Roadmap.md#current-plan-for-a-shared-review) records the implementation sequence.

## Previous homepage and bug audit — 2026-12-12

The homepage opens with **Start a review** above recent reviews and projects. Four compact specialist shortcuts sit under **Explore use cases**. The generic action opens the existing blank voice or text composer. Quick Jump also offers that action.

### Bug backlog

| Status | Issue | Fix and acceptance check |
|---|---|---|
| Verified | Dictated decimal quote quantities could be misread and excess rate precision could be truncated. | Express now reads 1.5 hours at ₹2,000 as ₹3,000 and leaves an unsupported five-decimal rate for confirmation. Previously saved quote snapshots retain their stored values, so a quote affected by the old parser needs review. |
| Verified | A valid 30-row delivery could return HTTP 500. Long pasted item names or units could also fail validation after calculation. | Express reconciled 30 rows with 60 findings and reopened the result. Oversized pasted fields become findings the user can correct. |
| Verified | A newer bathroom review could appear below older shared reviews and was absent from the full saved review list. | Both lists use the same records and sort by last update. Chrome reopened the original bathroom review and found it in both lists. |
| Verified | Review rows could show a stray `0` beside the status badge. | The sample label treats SQLite’s numeric flag as a boolean. Chrome checked the labels for ordinary reviews. |
| Verified | In an unfinished saved quote, changing only the quote mode left the update button disabled. | Chrome switched from checking an existing quote to preparing one and rendered the subtotal from the retained notes. |
| Verified | Failed project deletion produced no user-facing feedback. Unmatched addresses rendered a blank workspace. | Chrome simulated a failed delete, displayed the error and kept the project visible. An unmatched link displayed a recovery action that returned home. |
| Open | Answer accuracy outside the current acceptance fixtures is unmeasured, including live speech in noisy and code-mixed conditions. | Build a reviewed evaluation set across workflows, compare live providers and demo results independently, then improve the results with the most costly errors first. |
| Open | First-time task discovery and the relative popularity of workflows are unmeasured. | Observe users finding the primary action and the specialist shortcuts on phones and desktops. Measure actual use before presenting a ranked popularity list. |

The baseline passed **42/42** server tests and **6/6** client tests. The two new Express regressions failed before the fixes. Afterward `npm --prefix server test` passed **44/44**, `npm --prefix client test` passed **6/6**, and `npm --prefix client run build` passed. The Chrome walkthrough used disposable SQLite data, demo mode and simulated microphone scenarios. It exercised the five entry points at 390 px and 1440 px in both themes, and checked saved project, scope and stakeholder links.

The [follow-up plan](01_Phase_by_Phase_Roadmap.md#follow-up-plan-for-reliability-usability-and-answer-accuracy) tracks additional reliability checks, the answer evaluation set and first-time usability research.

### UI hierarchy and state visibility

- The React home groups tasks, recent reviews, and client projects on distinct surfaces. Shared typography, status badges, buttons, and fields use the existing paper and obsidian theme tokens.
- The review workspace shows the outcome and open findings up front. Selecting a finding opens its evidence and answer form beside the list on desktop and inline on phones. Quote subtotals and delivery discrepancies have dedicated summaries. Intake screens keep typed input and editable sample transcripts visible alongside recording.
- Project navigation identifies the current section. The scope ledger marks the version in view and keeps historical versions read-only while retaining their exports and stakeholder snapshots. Existing project IDs, review IDs, and stakeholder links continue through the established API routes.
- Verified with **42/42** Express tests, **6/6** client tests, the Vite production build, and the Chrome walkthrough on 1440 px desktop and 390 px mobile in both themes. Chrome checked finding selection and answer focus, review saves and reopen, corrected Hindi–English sample text, quote PDF generation, typed change intake, the superseded scope ledger entry, a stakeholder link to v1, and a saved legacy bathroom draft. Desktop and phone screenshots were inspected.
- The walkthrough used disposable SQLite data and simulated microphone input. Live speech and a physical microphone remain outside this run. The next release check involving speech is live provider and hardware verification.

### Hosted API key routing

- Gemini is primary for hosted text inference (overridable via `LLM_PROVIDER`). Groq Whisper is primary for hosted transcription. The shared key pool rotates past rejected or quota-limited credentials and only switches providers when all usable primary keys are on quota cooldown. Explicit local STT continues to select the speech worker.
- Hardened `hosted-keys.js`, `config.js`, `llm.js`, and `stt-client.js`: surfaced provider error reasons/causes and blocked-key details, expanded Gemini key-rejection reasons (IP/referrer/app restrictions), added `LLM_PROVIDER` config support, forwarded `responseSchema` and decline reasons in `llm.js`, and guarded Gemini STT inline audio payloads at 14 MiB.
- Server tests passed **42/42** (`cd server && npm test`, including mocked Gemini blocked-key rotation, `responseSchema` forwarding, and Groq-to-Gemini transcription).
- Live Gemini API verification from this environment was blocked by the sandbox proxy timeout; live verification requires running `cd server && npm run test:live -- gemini` locally.

### Spot the Gap release checks

| Area | Observed result |
|---|---|
| Quote | Express and desktop/mobile Chrome verified two maintenance visits at ₹4,500, ₹9,000 in the draft, and the same subtotal after confirming included travel. Express verified an open extra travel charge, revision rounds for three design concepts, a fixed quote check, hourly pricing with missing and confirmed hours, a separate monthly recurring subtotal, commercial readiness and exact approved-version linkage. Chrome generated quote PDFs in both themes. |
| Delivery | Express and Chrome verified 24 ordered, 20 received, 4 short, 2 damaged within the 20 and 18 undamaged. Express verified mismatched units, confirmed pack conversion, excess and unknown condition. Edited discrepancy and supplier text survived a save and reopen. |
| Lesson | Express and Chrome verified the unit-fractions observation, both tentative explanations and an equal-strip activity. The edited activity and check survived reopen. |
| Interviews | Express and Chrome verified attributed excerpts, separate time fields and the day/event question in the fictional case. Confirm, reject and leave-open decisions survived reopen. Retries recorded a single decision and stale writes returned 409. |
| General and routing | Express matched or requested expected clarification in **24/24** offline routing fixtures, including explicit, Auto, ambiguous, unsupported and code-mixed input. That routing test took about **36 ms** with the Express app already running. Chrome verified the blank composer, general offer, one ambiguous routing question and switching on retained material. |
| Snapshot compatibility | Captured a synthetic project with two approved versions, a change request, v1 stakeholder token, dedicated bathroom review and edited shared review through six legacy endpoints in a disposable SQLite database. Reopened and compared all six after upgrade. Used SQLite’s backup API, then separately reopened the copied database through the upgrade and a restored copy through the previous code. Existing IDs, approved scope content, link target and edited draft matched the capture. |
| Persistence and failures | Express verified guarded writes, duplicate request IDs and conflicts, grounded evidence, preserved revision after invalid model evidence, original and corrected sources and source-driven reconfirmation with edited wording retained. No incorrect arithmetic or lost saved edits were observed in the acceptance fixtures. |
| Mocked hosted inference | Express tests verified credential rejection, quota cooldown and respecting retry eligibility, Gemini fallback and schema correction. Unverified excerpts were rejected after the bounded correction attempt. |
| Live Groq | The retired `llama-3.3-70b-versatile` returned HTTP 404. `GROQ_MODEL=openai/gpt-oss-120b npm run test:live -- groq` passed synthetic extraction and the Express quote, with the expected ₹9,000. |
| Live Gemini | The configured `gemini-3.8-flash` returned HTTP 503. `GEMINI_MODEL=gemini-flash-latest npm run test:live -- gemini` passed synthetic extraction and the Express quote, with the expected ₹9,000. |
| Demo and voice | Credential-free startup and the five offline flows worked with the test keys cleared. Chrome verified a simulated unavailable microphone, text entry, a labelled Hindi sample transcript and a code-mixed correction. Server tests exercised English, Kannada and Hindi transcription fallback and Kannada–English and Hindi–English critical values. Client brief sample analysis remained labelled. |

### Commands and checks

- The `.env.example` reference documents 50 settings from Express, Compose, Vite, speech workers and the Chrome walkthrough. Optional overrides are commented out. Dotenv returned only the two blank provider key slots. A configuration check accepted Render-style port and storage paths and preserved the default upload limit. `docker compose --env-file .env.example config --quiet` and `git diff --check` passed.
- Pre-upgrade on Node 26.13.1, `npm test` passed **34/34** in `server/` and **6/6** in `client/`. `npm run build` in `client/` passed.
- Post-upgrade, `npm test` passed **40/40** in `server/` and **6/6** in `client/`. `npm run build` in `client/`, `docker compose config --quiet` and `git diff --check` passed.
- `sh client/scripts/spot-the-gap-browser.sh` passed all five homepage actions in headless Chrome at 1440 px in light mode and 390 px in dark mode. The check used disposable services and demo speech. It checked keyboard focus, horizontal overflow, saving and reopening, and Chrome PDF generation.
- Both provider-specific live commands passed with the model values recorded above. Mocked failover and demo results came from separate runs on disposable data.

### Changed areas

- `server/src/services/workflows` and `server/src/routes/find-missing.js` provide the registry contracts, routing, specialist output schemas, versioned snapshots, reviewer decisions and request handling. SQLite table names and project approval routes remain compatible.
- `client/src/pages`, the shared stylesheet and review editor components provide the five entry points, evidence and output editors, print preview, task switching and the saved review index. `client/scripts` contains the reproducible Chrome walkthrough.
- `server/src/services/llm.js`, configuration defaults and live smoke tests verify bounded hosted fallback and selected-provider inference through Express. Environment overrides remain active.
- [README](../README.md), [architecture](ARCHITECTURE.md) and [decisions](DECISIONS.md) describe the shipped behavior.

### Remaining limitations

- Offline interpretation is rule-based. Free-form pricing and delivery text outside supported patterns may need manual lines. References use paste and typed fields. Document extraction and real interview intake are outside this release.
- Live inference was observed on synthetic extraction and quote input. The configured Gemini Flash model needs a provider recovery or an available override such as the verified alias for its live smoke. Live STT/TTS and a hardware microphone were outside this verification run.
- The legacy migration and restore rehearsal used synthetic records in disposable copies. A production rollout still requires an operator backup and verification of the actual installation.

## Immediately before the implementation run

**Pre-upgrade baseline, 2026-12-11.** The active deliverables are the five-workflow upgrade plan and its hosted-provider foundation. The application still serves the existing BoloBrief screens. The generic priced quote, full fictional case, new review contracts and five-action redesign are planned.

| Area | Evidence and next check |
|---|---|
| Product and UI plan | Replaced the earlier competing release sequences in place. The roadmap carries forward the evidence panel, editable quote, delivery table and existing visual theme. It now requires five complete entries, including the unsure path and interactive fictional case. Requirements, execution guide, architecture, decisions and setup are aligned. |
| Provider infrastructure | Implemented Groq/Gemini REST adapters, three numbered key slots per provider, legacy key support, credential rejection, provider cooldowns, fallback, schema correction and isolated per-provider smoke commands. Updated server config, Compose, setup, provider labels and fixtures. No new runtime dependencies. |
| Automated checks | Initial backend run exposed five failures in hosted mocks and fixture setup. Converted fixtures to Groq Chat Completions, isolated real keys from regular tests and added a Gemini HTTP fixture. Final run on Node 26.13.1: `cd server && npm test` passed 34/34, including HTTP-level credential rejection, provider quota cooldown, recovery and Gemini schema correction. `cd client && npm test` passed 6/6. `cd client && npm run build`, `docker compose config --quiet` and `git diff --check` passed. |
| Next implementation work | Capture pre-upgrade compatibility fixtures, then extend registry metadata, source/decision contracts and the public review endpoint. Complete specialist API acceptance before UI work. |
| Open evidence | Live Groq/Gemini inference needs the operator’s credentials. The new screens and planned specialist outputs have no release walkthrough yet. |

See the [active roadmap](01_Phase_by_Phase_Roadmap.md) for the implementation sequence. Older findings and verification below refer to their dated releases.

## Historical hosted LLM provider update — 2026-12-10

- **Status** IMPLEMENTED; acceptance checks not run in this session.
- **Decision** Groq is now the only LLM adapter. Live use requires `GROQ_API_KEY`; missing credentials or demo mode use the labelled demo path. Local speech services remain independent options.
- **Changed areas** LLM adapter and health status, API settings/health payloads, client service labels, setup/configuration files, architecture and decision records, and removal of the unused local LLM client and dependency.
- **Verification** Static search and `git diff --check` only; automated tests, build and live Groq inference were not run.
- **Remaining limitation** Existing integration tests that used the removed local LLM protocol need conversion to mocked hosted-provider responses before the test suite can fully validate this change.
- **Next task** Convert local-protocol test fixtures to Groq-compatible fixtures, then run backend/frontend checks and a live hosted-provider smoke test.

## Find the Missing release

| Phase | Status | Observed result |
|---|---|---|
| Audit existing workflows | VERIFIED | Client projects extract and clarify requirements, then compare new asks against an approved baseline. The existing bathroom checker accepts site notes with an optional quote, returns its checklist and excerpts, and builds a draft from confirmed answers. Both legacy paths passed regression tests. |
| Shared function and routing | VERIFIED | The same brief and bathroom inputs produced the same findings through explicit selection and Auto. A vague scope request produced one question. A mixed Hindi–English delivery note asked for quantities and references. Unsupported work offered a general review. |
| New specialists | VERIFIED | A renovation draft captured measurements, materials, labour, exclusions and approval questions. A documented delivery of 20 boxes against 24 ordered returned a difference of −4 and reported two damaged boxes separately. Lesson review returned objective-linked classroom follow-up, and a mocked complete sample returned no findings. |
| Persistence and validation | VERIFIED | Tests covered concurrent and repeated request IDs, stale revisions, an answer of “five days”, workflow switches, draft reopening, malformed routing and unsupported evidence, retry, and local data deletion. Existing project and stakeholder tests passed. |
| App workflow | VERIFIED | A 390 px headless Chrome run exercised all five workflows and the general fallback using Express and Vite with an isolated database. It covered a corrected and labelled sample transcript, routing choice, follow-up, supplier confirmation, draft reopening, and the saved review list. |

- **Changed areas** Shared orchestration, registry and specialist handlers under `server/src/services/workflows`, API and SQLite review storage, the Find the Missing workspace and dashboard entry, regression tests, and architecture and decision records.
- **Commands and results** `cd server && npm test` passed **33/33**. `cd client && npm test` passed **6/6**. `cd client && npm run build` passed. `sh /private/tmp/bolobrief-find-missing-smoke.sh` passed the isolated Chrome run with a simulated microphone. `git diff --check` passed.
- **Remaining limitations** References use pasted text. Supplier arithmetic requires confirmed whole-number lines with matching units. Simple English dictated counts can populate editable rows. Offline routing and checklist language coverage is limited. Lesson and general offline checks offer bounded guidance.
- **Next outstanding check** Run `cd server && npm run test:live` against configured providers and check real microphone input with multilingual site and classroom notes.

## Previous two-workflow release

| Phase | Status | Evidence |
|---|---|---|
| Audit and shared guidance | VERIFIED | Inspected the tracked Markdown, Antigravity rules, application layers, provider adapters, persistence and tests. The IDE-neutral guide is in `AGENTS.md`. |
| Workflow foundation | VERIFIED | `GET /api/workflows` serves the two task IDs. Existing project routes keep their IDs and approved scope history. Bathroom checks save exact excerpts, open questions, confirmed answers and editable drafts with stale-write protection. |
| App redesign | VERIFIED | Chrome exercised task selection, typed and recorded input, demo labels, clarification, quote and baseline comparison, saving and reopening a bathroom draft, and scope version history. |
| Release checks | VERIFIED | 27 backend tests, 6 frontend tests, Vite production build, desktop and mobile browser smoke checks. The provider-backed briefing test used a local mock. |

- **Changed areas** Task registry and review routes under `server/src/services/workflows` and `server/src/routes/workflows.js`, SQLite migrations, client brief prompts and history, shared recording/transcription UI, task dashboard, renovation review screens, and cross-IDE guidance.
- **Browser acceptance** Express and Vite ran against an isolated SQLite database. In Chrome, a simulated microphone triggered the labelled demo transcript, the supplied bathroom example kept demolition, adhesive/grout and debris open, and the saved draft retained the contractor’s confirmed ₹65,000 and five days after refresh. The client path completed brief intake, a typed clarification, baseline approval, new request comparison, and v1/v2 history. The 390 px check verified typed renovation notes and viewport fit.
- **Remaining limitations** Actual LLM, STT and TTS inference were outside this verification run. Bathroom checks match English phrases and accept pasted quote text. Legacy samples without stored demo flags cannot be identified reliably from their database records.
- **Next outstanding check** Run `npm run test:live` with configured providers and verify multilingual microphone input on genuine site notes.

## Original release history

The sections below capture earlier client-project release milestones and test results.

## Status legend

- `NOT IMPLEMENTED` — no implementation work has begun.
- `PARTIAL` — some work exists or demo/unit paths pass, but acceptance criteria or live integrations are not all met.
- `BLOCKED` — cannot continue until a dependency or decision is resolved.
- `VERIFIED` — acceptance criteria passed and evidence (source files + executed tests) is recorded.

## Original prototype audit

| Capability | Status | Evidence / notes |
|---|---|---|
| 1. Voice recording & transcription | PARTIAL | `client/src/hooks/useAudioRecorder.js`, `client/src/pages/NewProject.jsx`, `server/src/routes/transcription.js`, `services/stt/app.py`. Demo fallback (`POST /api/stt/transcribe`) verified in `api.test.js` & `phase3.test.js` (`15/15` passing); `client` builds (`564ms`). Live browser mic & live STT model inference not exercised in automated tests. |
| 2. Kannada, Hindi & English handling | PARTIAL | `LanguageSelector.jsx` (`en-IN`, `kn-IN`, `hi-IN`, `ta-IN`, `te-IN`, `mr-IN`, `auto`), `stt-client.js` (`toWhisperLanguage`, `normalizeDetectedLanguage`), `services/stt/app.py`, `services/tts/app.py` (`_EDGE_VOICE_MAP`). Demo fallback & helper unit tests pass in `phase3.test.js` & `stt-client.test.js`; live multilingual STT/LLM accuracy not tested. |
| 3. Hosted LLM integration | PARTIAL | `server/src/services/llm.js` (`Chathosted LLM mock` / `ChatGroq`), `server/src/services/ai-orchestrator.js` (`callLLMWithRetry` + Zod). Offline health detection & demo fallback verified in `api.test.js` & `phase3.test.js`; live hosted LLM mock (`hosted Groq model`) & Groq inference not exercised (`llm_down` during audit). |
| 4. TTS provider integration | PARTIAL | `client/src/components/voice/AudioPlayer.jsx`, `client/src/utils/voiceSupport.js`, `server/src/routes/tts.js`, `server/src/services/tts-client.js`, `services/tts/app.py` (`edge-tts` / `DhVaani-0.5`). `/api/tts/status` offline reporting verified in `api.test.js`; live `edge-tts` / `DhVaani` synthesis not exercised (`tts_down` during audit). |
| 5. Requirement extraction & clarification | PARTIAL | `server/src/routes/conversations.js`, `server/src/schemas/aiSchemas.js` (`ExtractionSchema`, `ClarificationSchema`), `server/src/utils/criticalValues.js`. Demo-mode extraction, Zod schema validation, and `detectCriticalValues` verified in `api.test.js` & `phase2.test.js`; live LLM extraction & duplicate/conflict detection not implemented/tested. |
| 6. Requirement editing & grouping | VERIFIED | `client/src/pages/ProjectView.jsx`, `client/src/utils/requirementAnalysis.js`, `server/src/routes/projects.js` (`PATCH /requirements/:reqId`). Category grouping, inline editing (`description`, `category`, `priority`, `provenance`), and duplicate/conflict surfacing verified in `client` Vitest (`4/4` passing) and `phase2.test.js`. |
| 7. Project scope generation | VERIFIED | `client/src/pages/ScopeView.jsx`, `server/src/routes/scope.js` (`POST /generate`, `POST /regenerate`, `PUT /`), `ScopeSchema` in `aiSchemas.js`. Demo-mode generation & draft editing verified in `api.test.js` and `npm run build` (`596ms`). |
| 8. Scope approval & immutable versioning | VERIFIED | `server/src/routes/scope.js` (`POST /approve`, `POST /:versionId/approve`, `GET /versions`), `ScopeView.jsx`. Immutable `approved` & `superseded` guard (`400 IMMUTABLE_SCOPE`), `superseded` transition, and version history verified in `api.test.js` & `phase2.test.js`. |
| 9. Change request detection | VERIFIED | `client/src/pages/ChangeRequest.jsx`, `server/src/routes/changes.js` (`POST /analyze`), `ComparisonSchema` (`already_included`, `outside_scope`, `modification`, `conflict`, `needs_clarification`). Baseline guard (`400 NO_APPROVED_BASELINE`) & conflict detection verified in `api.test.js` & `phase2.test.js`. |
| 10. Change approval, rejection & defer | VERIFIED | `server/src/routes/changes.js` (`POST /:changeId/approve`, `reject`, `defer`), `ChangeRequest.jsx`, `ChangeRequestCard.jsx`. Transactional `BEGIN IMMEDIATE` approval, `409 BASELINE_CONFLICT`, `v(n+1)` snapshot, rejection, and `deferred` workflow verified in `api.test.js`, `phase2.test.js`, and `client` Vitest. |
| 11. Database persistence | VERIFIED | `server/src/db/schema.js` (`node:sqlite` WAL + `PRAGMA foreign_keys = ON` + safe migrations), `server/src/db/seed.js`. Verified across all backend tests. |
| 12. Docker startup & demo mode | VERIFIED | `docker-compose.yml` (`host.docker.internal` defaults for hosted LLM mock/STT/TTS + `MAX_UPLOAD_SIZE`), `docker compose up --build -d` verified (`bolobrief-backend-1` `:3001` & `bolobrief-client-1` `:5173` running, `200 OK` on `/api/health`, `/api/projects`, `/api/projects/:id/export`, and Vite proxy); demo mode without keys verified in automated tests. |
| 13. Security & audio privacy | VERIFIED | `server/src/index.js` (no `/uploads` static serving, CORS allowlist, `DELETE /api/data` confirmation), `transcription.js` (immediate `unlinkSync`), `settings.js` (explicit `consent`, `maxVoiceRefSizeBytes`). Verified in `api.test.js`. |
| 14. API validation & error handling | VERIFIED | `server/src/middleware/validate.js`, `server/src/middleware/errorHandler.js`, `server/src/utils/audioUpload.js`. Structured `{ error: { message, code } }` responses verified across backend tests. |
| 15. Technical feasibility investigation (Phase 5) | VERIFIED | `server/src/services/feasibility/{repo-reader,manifest-analyzer,investigator}.js`, `server/src/routes/feasibility.js`, `client/src/api/feasibility.js`, `ProjectView.jsx` Feasibility tab. Read-only local repo citation & unverified general mode verified in `phase5.test.js`. |
| 16. Client / stakeholder review links (Phase 6) | VERIFIED | `server/src/routes/review.js`, `client/src/api/review.js`, `client/src/pages/ReviewPage.jsx`, `ScopeView.jsx`. Expiring/revocable tokens (`410 LINK_REVOKED`/`LINK_EXPIRED`) and attributed responses verified in `phase6.test.js`. |

## Phase tracker

| Phase | Goal | Status | Exit condition |
|---|---|---|---|
| 0 | Audit, stabilise and protect current prototype | VERIFIED | Codebase inspected, `ARCHITECTURE.md` & `DECISIONS.md` updated, baseline tests (`15/15`) and frontend build (`617ms`) pass |
| 1 | Reliable multilingual voice intake | PARTIAL | Record → transcribe → edit → confirm & critical-value confirmation implemented and tested in demo mode; live STT runtime (`faster-whisper`/`SraVaani`) & noise/no-speech tests pending |
| 2 | Requirement extraction and clarification | PARTIAL | Structured Zod-validated extraction, provenance (`confirmed`, `inferred`, `assumed`, `client-approved`), source quotes, and one-at-a-time follow-ups verified; duplicate/conflict detection & grouping UI pending |
| 3 | Scope document and approved baseline | VERIFIED | Editable draft scope, explicit approval, immutable `approved` & `superseded` versions, version history, and printable PDF export verified |
| 4 | Scope change detection and change requests | VERIFIED | Baseline comparison, `already_included`/`outside_scope`/`modification`/`conflict`/`needs_clarification` classification, `approve`/`reject`/`defer`, and `v(n+1)` version creation verified |
| 5 | Technical feasibility investigation | VERIFIED | Read-only repository investigation (`repo-reader.js`, `manifest-analyzer.js`, `investigator.js`) produces file/line evidence and separates assumptions/unknowns (`phase5.test.js`) |
| 6 | Client / stakeholder review link | VERIFIED | Revocable expiring share link (`/review/:token`) supports read-only review and attributed comment/approval/change request (`phase6.test.js`) |
| 7 | Hardening, privacy, testing and release | PARTIAL | Rate limiting (`rateLimit.js`), `GET /api/projects/:id/export` + UI button, `phase7.test.js` & `regression-dataset.test.js` (`23/23` backend tests), `client` Vitest (`6/6` tests) + `vite build`, and `README.md`/`.env.example` verified; live Docker Compose startup & local hosted LLM mock/STT/TTS inference pending |

## Original release checklist

### Phase 0 — Audit

- [x] Record repository URL, branch and commit hash (`main` @ `bcde1dd`).
- [x] Inspect frontend and backend architecture (`docs/ARCHITECTURE.md`).
- [x] Inspect environment variables and secret handling (`server/src/utils/config.js`, `.env.example`).
- [x] Inspect database schema and persistence (`server/src/db/schema.js`, SQLite WAL).
- [x] Map UI actions to API endpoints and model providers.
- [x] Run the current app / tests and reproduce the existing voice-to-requirements flow (`npm test` 15/15).
- [x] Verify real STT, LLM and TTS health checks (`GET /api/health`, `GET /api/tts/status`).
- [x] Identify real inference vs deterministic demo behaviour (`ai-orchestrator.js`, `demo.js`).
- [x] Run baseline smoke tests (`server/tests/api.test.js`, `phase2.test.js`, `phase3.test.js`, `stt-client.test.js`).
- [x] Document bugs and technical debt (`docs/ARCHITECTURE.md` Section 12).

### Phase 1 — Voice intake

- [x] Recording states and duration/file limits (`useAudioRecorder.js`, 25 MB upload limit).
- [x] English transcription test (demo fallback in `phase3.test.js`).
- [x] Kannada transcription test (demo fallback in `phase3.test.js`).
- [x] Hindi transcription test (demo fallback in `phase3.test.js`).
- [x] Code-mixed Kannada-English & Hindi-English test (`phase3.test.js`).
- [x] Transcript correction and re-analysis (`TranscriptEditor.jsx`, `NewProject.jsx`).
- [x] Critical amount/date/deadline confirmation (`criticalValues.js` + `NewProject.jsx` checkbox).
- [ ] Live STT model (`faster-whisper` / `SraVaani-1.0` / Groq) no-speech, noise, and timeout verification.
- [x] Text-only fallback (`NewProject.jsx` text input mode).

### Phase 2 — Requirements intelligence

- [x] Structured requirement schema and validation (`server/src/schemas/aiSchemas.js`).
- [x] Categories and priority (`requirements` table & extraction/clarification prompts).
- [x] Provenance tracking (`confirmed`, `inferred`, `assumed`, `client-approved`) & `PATCH /requirements/:reqId`.
- [ ] Duplicate and conflict detection.
- [x] Missing-information detection (`missing_info`, `topics_remaining`).
- [x] One-at-a-time follow-up questions (`ClarificationSchema`, `ProjectView.jsx`).
- [x] User edits and requirement status/provenance changes (`PATCH /api/projects/:projectId/requirements/:reqId`).
- [x] Traceability from requirement to transcript evidence (`source_quote`, `source_message_id`).

### Phase 3 — Scope baseline

- [x] Scope overview and objectives.
- [x] In-scope deliverables and exclusions.
- [x] Assumptions and dependencies.
- [x] Timeline and milestones.
- [x] Budget and estimation assumptions.
- [x] Acceptance criteria.
- [x] Edit and preview scope (`ScopeView.jsx`).
- [x] Explicit approval action (`POST /api/projects/:projectId/scope/approve`).
- [x] Immutable version and timestamp (`400 IMMUTABLE_SCOPE`, `approved_at`).
- [x] Reopen and compare versions (`GET /api/projects/:projectId/scope/versions`).

### Phase 4 — Change ledger

- [x] New request capture for an existing project (`ChangeRequest.jsx`).
- [ ] Classification: already in scope / out of scope / modification / conflict / needs clarification (`CONFLICT` not yet in `ComparisonSchema`).
- [x] Baseline vs new request comparison (`POST /api/projects/:projectId/changes/analyze`).
- [x] Evidence and explanation for each classification (`reason`, `affected_section`).
- [x] Clarification questions for ambiguous changes (`clarifying_questions`).
- [x] Timeline and cost impact with explicit assumptions (`impact_estimate`).
- [x] Draft change request (`change_document`).
- [ ] Approve / reject / defer workflow (`approve` & `reject` implemented; `defer` missing).
- [x] New scope version only after approval (`BEGIN IMMEDIATE` + `409 BASELINE_CONFLICT`).

### Phase 5 — Technical feasibility

- [ ] Read-only GitHub connection or repository upload.
- [ ] Repository indexing / search.
- [ ] Relevant file and line references.
- [ ] Official documentation lookup (optional).
- [ ] Dependencies, risks and unknowns.
- [ ] Clear distinction between verified code evidence and general AI advice.

### Phase 6 — Stakeholder review

- [ ] Shareable scope review page.
- [ ] Expiring and revocable access token.
- [ ] Read-only default.
- [ ] Comment / request changes.
- [ ] Attributed approval and timestamp.

### Phase 7 — Release hardening

- [x] Backend automated tests for core workflows (`23/23` passing across `api`, `phase2`, `phase3`, `phase5`, `phase6`, `phase7`, `regression-dataset`, `stt-client`).
- [x] Automated frontend tests (`6/6` Vitest tests passing) & production `vite build` (`579ms`).
- [x] Data deletion, project JSON export (`GET /api/projects/:id/export`), rate limiting (`rateLimit.js`), and ephemeral STT audio controls (`DELETE /api/data`, immediate `unlinkSync`).
- [x] `.env.example` and `.gitignore` verified.
- [x] No secrets or weights committed.
- [x] Docker starts cleanly (`docker compose up --build -d` verified on `:3001` & `:5173`).
- [ ] README setup tested from a clean clone.
- [x] Known limitations documented (`docs/ARCHITECTURE.md` Section 12).

## Session log

Append one entry after each work session. Keep newest entry at the top.

### 2026-12-10 — CORS Origin Handling Fix

- **Phase / task:** Phase 7 — Bugfix (`Origin not allowed by CORS`)
- **Status:** VERIFIED
- **Files changed:** `server/src/index.js`, `server/tests/phase7.test.js`, `.env.example`, `docs/IMPLEMENTATION_STATUS.md`
- **Tests executed and results:** `cd server && npm test` (`24/24` passed, including loopback/same-host CORS allowlist & external origin rejection test).
- **Remaining limitations:** None for CORS on loopback/same-host; custom non-loopback deployment origins should be configured via `CORS_ORIGIN`.
- **Next task:** Start local hosted LLM mock (`hosted Groq model`), STT (`:8001`), and TTS (`:8002`) (or verify Groq LLM connectivity) and run `cd server && npm run test:live` to complete live-model verification.

### 2026-12-02 — Phase 7 Hardening, Export, Rate Limiting & Regression Tests

- **Phase / task:** Phase 7 — Quality, security, deployment and product polish
- **Status:** PARTIAL (all automated backend/frontend tests, build, and live Express+Vite smoke checks passed; Docker daemon & local hosted LLM mock/STT/TTS offline)
- **Files changed:** `server/src/middleware/rateLimit.js`, `server/src/utils/config.js`, `server/src/index.js`, `server/src/routes/projects.js`, `server/tests/phase7.test.js`, `server/tests/regression-dataset.test.js`, `client/src/api/projects.js`, `client/src/pages/ProjectView.jsx`, `client/src/test/criticalFlows.test.jsx`, `.env.example`, `README.md`, `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/IMPLEMENTATION_STATUS.md`
- **Tests executed and results:** `cd server && npm test` (`23/23` passed); `cd client && npm test` (`6/6` passed); `cd client && npm run build` (passed in `579ms`); live Express + Vite proxy check (`HEALTH: 200`, `EXPORT: 200`, `CLIENT_UI: 200`, `PROXY_HEALTH: 200`); `docker compose up --build -d` (`bolobrief-backend-1` & `bolobrief-client-1` running, `200 OK` on `/api/health`, `/api/projects`, `/api/projects/:id/export`, `:5173/`, `:5173/api/health`, then `docker compose down`); `cd server && npm run test:live` (Groq STT `whisper-large-v3-turbo` passed, local TTS skipped offline, Groq LLM `openai/gpt-oss-20b` aborted/timed out).
- **Remaining limitations:** Local hosted LLM mock (`:11434`), local STT (`:8001`), and local TTS (`:8002`) were offline during verification; Groq LLM `openai/gpt-oss-20b` timed out during `test:live`.
- **Next task:** Start local hosted LLM mock (`hosted Groq model`), STT (`:8001`), and TTS (`:8002`) (or verify Groq LLM connectivity) and run `cd server && npm run test:live` to complete live-model verification.

### 2026-12-01 — Phase 1–6 Stabilization, Frontend Tests, Feasibility & Stakeholder Review

- **Phase / task:** Stabilize Phase 1–4 gaps, complete Phase 2 UI, add Vitest + live-model smoke tests, implement Phase 5 (Technical Feasibility Investigation) and Phase 6 (Stakeholder Review Links).
- **Status:** VERIFIED (`17/17` backend tests, `4/4` frontend Vitest tests, `vite build`, live Groq LLM/STT smoke test)
- **Files changed:** `docker-compose.yml`, `server/package.json`, `server/src/index.js`, `server/src/utils/config.js`, `server/src/db/schema.js`, `server/src/schemas/aiSchemas.js`, `server/src/prompts/comparison.js`, `server/src/services/demo.js`, `server/src/routes/{scope,changes,projects,settings,feasibility,review}.js`, `server/src/services/feasibility/{repo-reader,manifest-analyzer,investigator}.js`, `server/tests/{phase2,phase5,phase6}.test.js`, `server/tests/live-smoke.js`, `services/stt/app.py`, `client/package.json`, `client/vite.config.js`, `client/src/App.jsx`, `client/src/api/{changes,feasibility,review}.js`, `client/src/utils/requirementAnalysis.js`, `client/src/components/changes/{ClassificationBadge,ChangeRequestCard}.jsx`, `client/src/pages/{ProjectView,ChangeRequest,ScopeView,ReviewPage}.jsx`, `client/src/test/{setup.js,requirementAnalysis.test.js,criticalFlows.test.jsx}`, `docs/{IMPLEMENTATION_STATUS,DECISIONS}.md`.
- **Tests executed and results:** `cd server && npm test` (`17/17` passed); `cd client && npm test` (`4/4` passed); `cd client && npm run build` (passed in `596ms`); `cd server && npm run test:live` (Groq LLM `openai/gpt-oss-20b` + Groq STT `whisper-large-v3-turbo` passed; local TTS skipped offline); `docker compose config --quiet` (valid).
- **Remaining limitations:** Docker daemon was not running locally for live `docker compose up --build`; local hosted LLM mock (`:11434`) and local TTS (`:8002`) were offline during live smoke check.
- **Next task:** Start Docker Desktop to run `docker compose up --build` and verify live container startup + local hosted LLM mock/TTS when running.

### 2026-12-01 — Complete Repository Audit & Verification

- **Phase / task:** Complete repository audit (14 functional/security areas + 8 known architectural issues) against `main` (`c7cb1fa`)
- **Status:** VERIFIED (audit & documentation updates completed; no application code modified)
- **Files changed:** `docs/IMPLEMENTATION_STATUS.md`, `docs/ARCHITECTURE.md`
- **Tests executed and results:** `cd server && npm test` (`15/15` passed across `api.test.js`, `phase2.test.js`, `phase3.test.js`, `stt-client.test.js`); `cd client && npm run build` (passed in `564ms`); `docker compose config --quiet` (exit code `0`; Docker daemon not running); local service probes (`llm` down, `stt` `:8001` up, `tts` `:8002` down).
- **Verified behaviour:** Confirmed Phases 0–3 core backend workflows, SQLite WAL persistence, Zod validation, baseline conflict guards, `/uploads` removal, `DELETE /api/data` confirmation, and `/api/tts/status` accuracy.
- **Known issues / gaps:** (1) `docker-compose.yml` defaults `STT_URL=http://stt:8001` & `TTS_URL=http://tts:8002` even though `stt`/`tts` are in `with-models` profile; (2) `PUT /scope/:versionId` in `scope.js` does not guard `status === 'superseded'`; (3) `settings.js` (`10 MB`) and `services/stt/app.py` (`25 MB`) still hardcode upload limits instead of reading `MAX_UPLOAD_SIZE`; (4) `CONFLICT` classification & `defer` workflow missing in Phase 4; (5) Phase 2 duplicate/conflict detection & inline requirement editing/grouping UI incomplete; (6) no automated frontend tests or live-model integration tests; (7) Phases 5 & 6 not implemented.
- **Next task:** Fix remaining Phase 1–4 gaps (Docker `STT_URL`/`TTS_URL`, `superseded` immutability guard, `CONFLICT` + `defer`, live model verification) or begin Phase 5 (Technical Feasibility Investigation) upon user approval.

### 2026-12-01 — Repository Audit & Documentation Sync

- **Phase / task:** Repository audit, verification against roadmap/functional requirements, and documentation sync
- **Status:** VERIFIED (documentation & existing tests/build checked; no application code modified)
- **Files changed:** `docs/IMPLEMENTATION_STATUS.md`, `docs/ARCHITECTURE.md`
- **Tests executed and results:** `cd server && npm test` (15/15 passed across `api.test.js`, `phase2.test.js`, `phase3.test.js`, `stt-client.test.js`); `cd client && npm run build` (passed in 617ms).
- **Verified behaviour:** Confirmed actual implementation across `client/`, `server/`, and `services/` matches `ARCHITECTURE.md` (with minor doc updates for `schema.js` columns, test files, and implemented Phase 1–3 UI/API features). Confirmed `GEMINI.md` and `.agent/rules/implementation-workflow.md` are in place.
- **Known issues / gaps:** `CONFLICT` classification and `defer` status missing in Phase 4 change requests; duplicate/conflict detection and inline requirement grouping UI missing in Phase 2; Phase 5 (Technical Feasibility) is design-only; Phase 6 (Stakeholder Review Links) is not started; live Docker Compose & live hosted LLM mock/SraVaani/DhVaani inference not exercised in offline test environment.
- **Next task:** Implement Phase 5 (Technical Feasibility Investigation Service) or complete remaining Phase 4 (`CONFLICT` + `defer`) and live Docker/model verification.

### 2026-12-01 — Phase 3 (Voice & Model Reliability) & Phase 4 (Feasibility Design)

- **Phase / task:** Architecture Review Phase 3 (Voice & Model Reliability) + Phase 4 (Technical Feasibility Investigation Design)
- **Status:** VERIFIED (Phases 1–3 tests + frontend build); Phase 4 documented as design-only
- **Files changed:** `server/src/utils/config.js`, `server/src/services/stt-client.js`, `server/src/services/ai-orchestrator.js`, `server/src/index.js`, `server/src/routes/settings.js`, `server/tests/phase3.test.js`, `client/src/contexts/AppContext.jsx`, `client/src/pages/Settings.jsx`, `client/src/pages/NewProject.jsx`, `client/src/components/layout/Sidebar.jsx`, `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/IMPLEMENTATION_STATUS.md`
- **Tests executed and results:** `cd server && npm test` (15/15 passed across `api.test.js`, `phase2.test.js`, `phase3.test.js`, `stt-client.test.js`); `cd client && npm run build` (passed in 675ms).
- **Verified behaviour:** `STT_PROVIDER` defaults independently of the hosted LLM provider; `/api/health` and `/api/settings` expose active `provider`, `model`, and `mode` (`local` | `external` | `demo` | `browser-fallback`); unavailable services with `DEMO_MODE=auto` start cleanly in demo mode; multilingual (`en-IN`, `kn-IN`, `hi-IN`) and code-switched (Kanglish/Hinglish) flows tested; `NewProject` requires confirmation of detected critical transcript values.
- **Known issues:** Docker daemon not running locally for container startup test; live hosted LLM mock/SraVaani/DhVaani model inference not executed in offline test environment.
- **Next task:** Runtime verification with Docker Compose and configured hosted services, or Phase 4 implementation when approved.

### 2026-12-01 — Phase 2 (Requirement and Scope Integrity)

- **Phase / task:** Architecture Review Phase 2 — Requirement and Scope Integrity
- **Status:** VERIFIED (backend tests + frontend build)
- **Files changed:** `server/src/db/schema.js`, `server/src/schemas/aiSchemas.js`, `server/src/utils/criticalValues.js`, `server/src/services/ai-orchestrator.js`, `server/src/prompts/extraction.js`, `server/src/prompts/clarification.js`, `server/src/routes/projects.js`, `server/src/routes/conversations.js`, `server/src/routes/scope.js`, `server/src/routes/changes.js`, `server/tests/phase2.test.js`, `client/src/api/projects.js`, `client/src/pages/ProjectView.jsx`, `client/src/pages/ChangeRequest.jsx`, `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/IMPLEMENTATION_STATUS.md`
- **Tests executed and results:** `cd server && npm test` (11/11 passed); `cd client && npm run build` (passed in 622ms).
- **Verified behaviour:** Requirement provenance (`confirmed`, `inferred`, `assumed`, `client-approved`) persisted and editable via `PATCH /api/projects/:projectId/requirements/:reqId`; Zod validation enforced on LLM JSON; `detectCriticalValues` extracts budgets/deadlines/quantities; change analysis requires an approved baseline (`400 NO_APPROVED_BASELINE`); concurrent stale change approval returns `409 BASELINE_CONFLICT`; approved changes produce full revised scope snapshots with `parent_version_id`, `change_request_id`, and `revision_metadata`.
- **Known issues:** Live hosted LLM mock/Groq Zod validation path not exercised against live model in offline test suite.
- **Next task:** Phase 3 — Voice and Model Reliability.

### 2026-12-01 — Architecture Review & Phase 1 (Reliability and Security)

- **Phase / task:** Architecture audit (`docs/ARCHITECTURE.md`) + Phase 1 Reliability and Security
- **Status:** VERIFIED (backend tests + frontend build + compose config)
- **Files changed:** `server/src/index.js`, `server/src/utils/config.js`, `server/src/utils/audioUpload.js`, `server/src/routes/transcription.js`, `server/src/routes/settings.js`, `server/src/routes/tts.js`, `server/src/services/tts-client.js`, `server/src/services/ai-orchestrator.js`, `server/package.json`, `server/tests/api.test.js`, `docker-compose.yml`, `client/src/components/common/DemoModeBanner.jsx`, `client/src/components/layout/Sidebar.jsx`, `client/src/api/client.js`, `client/src/api/settings.js`, `client/src/api/conversations.js`, `client/src/api/changes.js`, `docs/ARCHITECTURE.md`, `docs/DECISIONS.md`, `docs/IMPLEMENTATION_STATUS.md`
- **Tests executed and results:** `cd server && npm test` (8/8 passed); `cd client && npm run build` (passed in 643ms); `docker compose config --quiet` (valid; Docker daemon not running locally).
- **Verified behaviour:** `/uploads` static route returns 404; `DELETE /api/data` requires confirmation header; `/api/tts/status` reports real backend/unavailable status; `DemoModeBanner` renders when `demoMode` is active; real service health is no longer masked when demo mode is forced.
- **Known issues:** Docker daemon was not running locally for live container startup test; Phase 2 (Requirement & Scope Integrity) and Phase 3 (Voice & Model Reliability) pending.
- **Next task:** Phase 2 — Requirement and Scope Integrity.

---

## Original release blockers and open questions

| Item | Impact | Owner / action | Status |
|---|---|---|---|
| Live Docker Compose startup | Verified `docker compose up --build -d` on `:3001` & `:5173` | Torn down cleanly with `docker compose down` | RESOLVED |
| Live hosted LLM and speech service verification | Only demo-mode, unit paths, and Groq STT health verified; Groq LLM timed out and local services were offline | Configure Groq and speech services, then run `cd server && npm run test:live` and run `cd server && npm run test:live` | OPEN |
| Phase 5 & Phase 6 priority | Both Phase 5 (Feasibility) and Phase 6 (Review Links) implemented and verified | N/A | RESOLVED |
