# Antigravity Prompt — Implement BoloBrief in Phases

You are the senior full-stack engineer responsible for extending an existing working application called BoloBrief. Do not rebuild it from scratch and do not replace working functionality without a demonstrated reason.

## Product purpose

BoloBrief is a voice-first AI project requirements, scope and change-ledger assistant for IT professionals across roles and working settings: software engineers, QA, DevOps, data engineers, architects, tech leads, product/project managers, business analysts, consultants, independent professionals, freelancers and small IT teams.

Core workflow:

**Voice brief → transcript verification → structured requirements → intelligent clarification → editable scope → approved baseline → new request → scope comparison → change request.**

A later extension adds technical feasibility investigation against a read-only GitHub repository.

## Important starting context

The existing prototype already has a New Voice Brief flow, language selection, recording/transcription, editable transcript, Confirm & Analyze Requirements, requirement generation/review/grouping and budget input. It also has Projects / Project Ledger and Voice & Engine Settings. The inspected UI showed LLM ONLINE, STT ONLINE and TTS DEMO. The product owner says the voice brief and requirement-review flow is implemented.

Do not assume the UI status labels guarantee real model functionality. Inspect and test each provider.

## Rules for working in this repository

1. First inspect the current repository, README, package files, routes, components, environment configuration and database.
2. Run the app and reproduce the existing workflow before modifying anything.
3. Preserve existing branding, usable design patterns and working behaviour.
4. Use JavaScript unless the current repository already uses TypeScript; do not migrate languages as part of this work.
5. Make small, reviewable changes. Do not perform a wholesale rewrite.
6. Never claim a feature is implemented unless you have run it.
7. Do not invent model APIs. Read the installed model's official inference examples and test a minimal script before integration.
8. Keep model weights, credentials, private audio and `.env` out of Git.
9. The app must launch in demo mode without API keys or model downloads.
10. Do not load all large models simultaneously on a 16 GB Apple Silicon machine. Use lazy loading and sequential inference where necessary.

## Phase 0 — Audit

- Inspect and run the current app.
- Map the current voice workflow and APIs.
- Identify real vs demo model integrations.
- Check persistence and errors.
- Write `docs/CURRENT_STATE.md` with working, partial, demo and missing features.
- Create a baseline smoke test.
- Do not modify core behaviour until the audit is complete.

## Phase 1 — Voice reliability

- Improve recording states, transcript review, retry and text fallback.
- Preserve language selection and support English, Kannada and Hindi first.
- Preserve code-mixed input and technical terms.
- Confirm uncertain budget, dates and quantities.
- Create STT provider adapters and honest health checks.
- Add fixed speech test examples.

## Phase 2 — Requirements intelligence

- Extract structured requirements with categories, priority, certainty and source quote.
- Support explicit, inferred, assumed and unknown values.
- Identify duplicates and conflicts.
- Add one-at-a-time contextual clarification questions.
- Allow user edits and mark open decisions.
- Validate model JSON against a schema.

## Phase 3 — Scope and baseline

- Generate an editable scope from confirmed requirements.
- Include overview, users, in-scope, exclusions, assumptions, dependencies, timeline, budget, acceptance criteria and open decisions.
- Add explicit Approve & Lock Baseline action.
- Store immutable scope versions and source requirement references.
- Never silently overwrite an approved version.

## Phase 4 — Scope change detection

- Add New Client Request to an existing project.
- Transcribe and verify the request.
- Compare it with the latest approved scope and approved change history.
- Classify items as ALREADY_IN_SCOPE, OUT_OF_SCOPE, MODIFICATION, CONFLICT or NEEDS_CLARIFICATION.
- Show a side-by-side baseline vs new request comparison with evidence.
- Generate editable change requests with estimate assumptions.
- Require human approval before changing the baseline.
- Approved changes create a new scope version.

## Phase 5 — Technical feasibility (after Phase 4 works)

- Add read-only GitHub connection or uploaded/local repository indexing.
- Investigate files, models, routes, services and tests.
- Optionally search official documentation.
- Return conclusions with file paths, line references, dependencies, risks and unknowns.
- If no repository is connected, label results as general analysis rather than codebase-verified.
- Do not modify code or create commits automatically.

## Phase 6 — Stakeholder review link

- Add expiring, revocable, read-only share links for scope versions.
- Allow optional comments or approve/request-changes actions.
- Attribute decisions and timestamps.
- Do not allow anonymous editing of the approved baseline.

## Phase 7 — Hardening and release

- Add unit/integration tests for the core workflow.
- Test Kannada, Hindi, English, code-switching, noise, transcription correction and critical values.
- Test Ollama offline, STT unavailable and TTS unavailable.
- Add privacy controls and deletion support.
- Ensure Docker starts the app in demo mode with no secrets or model files.
- Document native-Mac model setup separately from Docker setup.

## Required final outputs

- Updated working application.
- `docs/CURRENT_STATE.md`.
- `docs/IMPLEMENTATION_STATUS.md` showing phase status, files changed and tests run.
- Updated README and `.env.example`.
- Working `docker-compose.yml` if not already present.
- Automated tests for the core scope lifecycle.

## Execution behaviour

Work one phase at a time. At the end of each phase:

1. Run the app.
2. Run relevant tests.
3. Summarise completed items and known limitations.
4. Do not move to the next phase if the current phase breaks the existing workflow.

Start now with Phase 0. Inspect the actual repository and report the current architecture and gaps before implementing Phase 1. After the audit, continue with the highest-priority incomplete phase unless a blocking issue requires clarification.
