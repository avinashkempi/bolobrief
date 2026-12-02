# BoloBrief — Architecture and Product Decision Log

Record durable decisions here so the agent does not repeatedly revisit settled choices. Newest decisions go first. A decision can be superseded, but do not silently delete history.

## Decision template

### DEC-XXX — Short title
- **Date:** YYYY-MM-DD
- **Status:** PROPOSED / ACCEPTED / SUPERSEDED
- **Context:** What problem or trade-off triggered this decision?
- **Decision:** What have we chosen?
- **Alternatives considered:** What else was considered?
- **Consequences:** What changes, limitations or follow-up work result?

---

## Architecture & Security Decisions

### DEC-009 — Zero-dependency in-memory rate limiting & JSON project data export
- **Date:** 2026-12-02
- **Status:** ACCEPTED
- **Context:** Phase 7 hardening required API rate limiting and per-project data export without adding unnecessary external dependencies or breaking single-node local deployment.
- **Decision:** Implement `createRateLimiter` (`server/src/middleware/rateLimit.js`) as a configurable fixed-window in-memory limiter (`RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX`) returning `429 RATE_LIMITED` with standard `X-RateLimit-*` headers, and add `GET /api/projects/:id/export` returning a complete project JSON bundle with `Content-Disposition: attachment`.
- **Consequences:** Single-instance deployments are protected from request bursts without Redis or extra npm packages; multi-instance deployments would need a shared store later.

### DEC-008 — Read-only Technical Feasibility Investigator & Tokenized Stakeholder Review Links
- **Date:** 2026-12-01
- **Status:** ACCEPTED
- **Context:** Phase 5 required repository-grounded feasibility analysis without executing untrusted repo code, and Phase 6 required sharing scope snapshots with external stakeholders without granting full app access or allowing silent baseline edits.
- **Decision:** Implement `createRepoReader` (`server/src/services/feasibility/repo-reader.js`) strictly read-only (GitHub REST API or path-traversal-guarded local directory) with static manifest parsing (`manifest-analyzer.js`) and Zod-validated `FeasibilityReportSchema` citations; implement `review_links` and `review_responses` in SQLite with cryptographic 48-char hex tokens, expiration, revocation (`410 LINK_REVOKED`/`LINK_EXPIRED`), and read-only public routes (`/api/review/:token`).
- **Consequences:** External reviewers can inspect scope snapshots and submit attributed comments/approvals/change requests without mutating `scope_versions`, and feasibility reports explicitly separate `verified_findings` from `assumptions` and `unknowns`.

### DEC-007 — Independent AI provider defaults & explicit mode telemetry
- **Date:** 2026-12-01
- **Status:** ACCEPTED
- **Context:** `STT_PROVIDER` previously inherited `LLM_PROVIDER`, and `/api/health` / `/api/settings` returned only boolean flags without active model names or execution modes (`local` vs `external` vs `demo`).
- **Decision:** Default `STT_PROVIDER` independently to `'local'`, expose `details.{llm,stt,tts}` (`available`, `provider`, `model`, `mode`) on `/api/health` and `/api/settings`, and require explicit user confirmation of detected critical values in the transcript review UI.
- **Consequences:** Operators and users can immediately distinguish local inference, external cloud APIs, browser fallbacks, and demo mode.

### DEC-006 — Enforce Zod validation, requirement provenance, and transactional baseline conflict guards
- **Date:** 2026-12-01
- **Status:** ACCEPTED
- **Context:** LLM outputs could drift from expected JSON shapes, requirements lacked provenance (`confirmed`, `inferred`, `assumed`, `client-approved`), and concurrent change approvals could silently overwrite a newer approved baseline.
- **Decision:** Validate all LLM JSON responses in `callLLMWithRetry` using Zod (`server/src/schemas/aiSchemas.js`), require an explicitly `approved` baseline for change analysis (`400 NO_APPROVED_BASELINE`), store `baseline_scope_version_id` on every change request, and wrap change approval in `BEGIN IMMEDIATE` with a `409 BASELINE_CONFLICT` check.
- **Consequences:** Draft scopes can no longer be used as change-detection baselines, and stale change requests must be re-analyzed if another change was approved first.

### DEC-005 — Remove static `/uploads` hosting and require explicit confirmation for `DELETE /api/data`
- **Date:** 2026-12-01
- **Status:** ACCEPTED
- **Context:** Persisted voice-cloning reference recordings (`uploads/voice-ref-*`) were exposed via unauthenticated `express.static('/uploads')`, and `DELETE /api/data` had no confirmation guard and left voice reference files on disk.
- **Decision:** Remove `/uploads` static serving, add shared audio `fileFilter` validation, require `X-Confirm-Delete: DELETE_ALL_DATA` (or body `confirm`) on `DELETE /api/data`, and delete persisted voice-reference files during data wipe.
- **Consequences:** Voice-reference audio is only read server-side by `POST /api/tts/synthesize` and cannot be fetched directly over HTTP.

## Initial product decisions

### DEC-001 — Product audience includes all IT professionals
- **Date:** 2026-12-01
- **Status:** ACCEPTED
- **Context:** BoloBrief was initially described too narrowly around freelancers.
- **Decision:** Support IT professionals across roles and working settings, including software engineers, QA, DevOps/cloud, data engineers, architects, tech leads, product/project managers, business analysts, consultants, independent professionals, freelancers and small IT teams.
- **Consequences:** Use role-neutral language in the interface and product documents. A project request can originate from a client, manager, product owner, architect, colleague or stakeholder.

### DEC-002 — Approved scope is the comparison baseline
- **Date:** 2026-12-01
- **Status:** ACCEPTED
- **Context:** Change detection is unreliable if the original agreement can silently change.
- **Decision:** Only an explicit human approval creates an approved baseline. Approved versions are immutable. An approved change produces a new version.
- **Consequences:** The data model must retain version history, approver, timestamp and source requirements.

### DEC-003 — Local-first AI with graceful demo mode
- **Date:** 2026-12-01
- **Status:** ACCEPTED
- **Context:** Local development uses an Apple Silicon MacBook Air M5 with 16 GB unified memory; portable demo must not need API keys or model weights.
- **Decision:** Keep local model providers behind adapters, use lazy/sequential loading, and ensure the application launches in clearly labelled demo mode without model services.
- **Consequences:** Docker startup must not attempt to download or load large AI weights. Demo outputs must be clearly distinguished from real inference.

### DEC-004 — Human approval for commitments and external actions
- **Date:** 2026-12-01
- **Status:** ACCEPTED
- **Context:** AI may mishear or infer critical commercial and technical details.
- **Decision:** Require user review/approval before locking scope, accepting changes or sending/creating client-facing or external actions.
- **Consequences:** Preserve transcript evidence, show assumptions and confirm critical values.
