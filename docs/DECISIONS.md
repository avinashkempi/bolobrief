# Spot the Gap — architecture and product decision log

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

### DEC-019 — Optional use cases alongside shared intake

- **Date** 2026-12-12
- **Decision** Keep the shared review as the default and restore the four homepage shortcuts as explicit selections.
- **Consequences** The shortcuts reuse registered handlers and saved review URLs. This updates the homepage decision in DEC-018.

### DEC-018 — One review for all new material

- **Date** 2026-12-12
- **Decision** Use one gap check for new voice and text reviews with optional references. Remove automatic task classification and specialist entry points from the React app.
- **Consequences** The existing shared coordinator still stores attributed sources and answers. Saved records keep their handlers and IDs. Older clients can explicitly call specialist APIs, and project and stakeholder URLs retain their original records. This supersedes the review selection and homepage decisions in DEC-011 and DEC-014.

### DEC-017 — Split hosted API key usage by workload

- **Date** 2026-12-11
- **Decision** Use Gemini for text inference and Groq Whisper for hosted transcription. Share credential validation across consumers and track quota cooldowns per key and model. Switch only after all usable primary keys are on quota cooldown. This supersedes the provider order and quota scope in DEC-013 and the STT default in DEC-007.
- **Consequences** Configuring both pools enables cross-provider fallback for text and recordings. Deployments with Groq keys use hosted transcription by default. Explicit local STT continues to use the local speech worker.

### DEC-015 — Typed review snapshots and approval boundaries

- **Date** 2026-12-11
- **Status** Implemented.
- **Decision** Add schema-version 2 JSON to `missing_reviews` and use the existing transactional request table. Store the selected workflow, attributed sources and revisions, scoped answers, generated results and manually edited wording. Preserve older rows through read defaults.
- **Consequences** Specialist changes recalculate on the retained sources. Source changes can reopen dependent answers while retaining authored output. Quote pricing and delivery arithmetic run in application code. The fictional fixture and its history stay scoped to each review. Only the existing project approval routes can approve a baseline or change.

### DEC-016 — Replace the retired Groq default

- **Date** 2026-12-11
- **Status** Implemented and live verified with synthetic input.
- **Decision** Default Groq chat to `openai/gpt-oss-120b` in server config, the example environment and Compose. Existing environment overrides remain effective. [Groq deprecations](https://console.groq.com/docs/deprecations)
- **Evidence** The former default returned HTTP 404 in the live smoke. The replacement passed extraction and the Express maintenance quote. Mocked Gemini covered schema correction and quota fallback. Live Gemini passed with `gemini-flash-latest` after the configured Flash model returned HTTP 503.

### DEC-014 — One coordinator and five user entry points

- **Date** 2026-12-11
- **Status** Implemented. See the current acceptance results in [implementation status](IMPLEMENTATION_STATUS.md).
- **Decision** Extend `findMissing` and its registry with scoped specialist contexts, typed tools and source-backed outputs. Keep the five homepage actions distinct from internal workflow IDs. Use existing project services for approved scope changes. Complete the fictional interview case within this release.
- **Consequences** Reuse DEC-010 and DEC-011 for compatibility. The two-entry homepage and original audience restriction in DEC-001 are superseded for new reviews. Apply the existing dual-theme design system after the shared API passes the release scenarios.

### DEC-013 — Hosted provider and credential fallback

- **Date** 2026-12-11
- **Status** Accepted and implemented. Supersedes the sole-provider portion of DEC-012.
- **Decision** Use Groq and Google Gemini through server-side HTTP adapters with numbered credentials, process-local credential rejection and shared provider cooldowns. Prefer Groq for compatibility. Continue using the same Zod and evidence validation on both.
- **Consequences** Configuring both providers permits the same review text to reach either on fallback. Speech remains independently configured. Shared quotas call for provider failover. Additional keys support credential replacement. The default app still starts without credentials.

### DEC-011 — Shared review orchestration and saved routing

- **Decision** Keep specialist modules behind one Find the Missing service. Honour explicit task selection first, use Auto for an unspecified task, and store the resolved workflow and evidence in a separate review snapshot.
- **Consequences** A shared review can use existing brief and bathroom analysis without changing project history. Supplier reconciliation uses confirmed integer inputs. Exact excerpt and registry validation protect model boundaries. Saved review IDs, revisions and request keys support continuation and retries.

### DEC-010 — Explicit task selection and workflow-specific handlers

- **Date** 2026-12-10
- **Status** ACCEPTED
- **Decision** Serve task metadata from an ID-keyed registry. Route the client brief to the existing Project APIs and scope lifecycle. Route bathroom quote reviews to a deterministic checklist and draft builder with SQLite revision checks.
- **Consequences** Both workflows reuse the voice and provider adapters. Future tasks can add a reference and review handler while existing project and review IDs keep their current routes. Bathroom results on typed notes work offline. Provider-based client sample results carry a demo label.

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
- **Context:** Speech provider selection was coupled to LLM configuration, and `/api/health` / `/api/settings` returned only boolean flags without active model names or execution modes.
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
- **Decision:** Keep optional speech model providers behind adapters and ensure the application launches in clearly labelled demo mode without AI services.
- **Consequences:** Docker startup must not attempt to download or load large AI weights. Demo outputs must be clearly distinguished from real inference.

### DEC-004 — Human approval for commitments and external actions
- **Date:** 2026-12-01
- **Status:** ACCEPTED
- **Context:** AI may mishear or infer critical commercial and technical details.
- **Decision:** Require user review/approval before locking scope, accepting changes or sending/creating client-facing or external actions.
- **Consequences:** Preserve transcript evidence, show assumptions and confirm critical values.

### DEC-012 — Hosted LLM providers only

- **Date** 2026-12-10
- **Status** Sole-provider choice superseded by DEC-013. Hosted inference remains the deployment model.
- **Context** BoloBrief should run language models hosted by web services, with Groq as its current provider.
- **Decision** Use Groq as the sole LLM adapter and require `GROQ_API_KEY` for live inference. Missing credentials or explicit demo mode use the labelled deterministic demo path. Local STT/TTS remain separate speech-service options.
- **Consequences** Remove local LLM dependencies, configuration, status flags, startup checks, and setup guidance. Adding another hosted provider requires a remote provider adapter and explicit configuration.
