# BoloBrief phased implementation plan

The app helps users verify what they heard, compare it with the relevant reference, and decide what to confirm. This release exposes **Review a client brief** and **Check a renovation quote**, starting with bathrooms.

| Phase | Work | Exit check |
|---|---|---|
| 1. Audit and handoff | Read the Markdown guidance and inspect React routes, Express APIs, SQLite migrations, AI provider adapters, speech workers and existing tests. Make the Antigravity entry point refer to the shared guide. | Identify reusable code and record what depends on live services or demo data. |
| 2. Workflow foundation | Use a task registry and explicit routing. Reuse project requirements, scope approval and change analysis for client briefs. Add a bathroom checklist, exact source excerpts, optional quote comparison, confirmation and version-guarded draft saves. | API tests preserve historical IDs, cite actual text, leave unanswered items open, reject stale edits and verify prior baselines. |
| 3. App redesign | Add task selection, a shared record-and-correct experience, a project library and saved renovation reviews. Put evidence and a question beside each finding, then let contractors confirm details and edit the draft. | Complete both workflows from the task chooser, revisit saved work and see sample outputs labelled. |
| 4. Release verification | Run backend and frontend suites, production build and a local browser smoke test. Record provider coverage, limitations and run instructions. | Confirm source handling, draft persistence and the immutable approved scope history. |

To add a workflow, define its input, reference, checks and output. Register the task and implement its handler or reuse existing domain routes. Use the existing voice intake and API error handling. Add acceptance cases for the new workflow’s evidence and decisions. Supplier deliveries against invoices, reteaching decisions, and authorised case timeline reviews are examples for future releases.

## Original project roadmap

The sections below record the original client-project roadmap and initial milestones. See the release plan above for current priorities and [implementation status](IMPLEMENTATION_STATUS.md) for execution evidence.

## 0. Product direction and priorities

BoloBrief should not become a generic meeting summariser, voice recorder, chatbot or full project-management suite. Its core workflow is:

**Speak → Transcribe → Clarify → Structure requirements → Approve scope → Compare new requests → Prepare a change decision.**

A second, differentiating workflow is **technical feasibility investigation**: take a spoken technical question, inspect available project context or a connected repository, and return a recommendation with evidence. Build this after the scope lifecycle is reliable.

### Product principles

1. **Voice is the main input.** Users should be able to complete the primary flow by speaking. Text editing remains available for correction and accessibility.
2. **All IT roles, not only freelancers.** A request may come from a client, manager, product owner, architect, colleague or stakeholder.
3. **Preserve the source.** Keep the original transcript and distinguish what the speaker explicitly said from AI inferences and assumptions.
4. **Never invent commitments.** Budget, deadline, scope, estimates and feasibility claims must be confirmed or clearly labelled as estimates/unknowns.
5. **Approval creates the baseline.** Do not compare future requests against an unapproved draft.
6. **Explain every change.** Show the new request, the relevant original scope item and why the system classified it as a change.
7. **Hosted AI with graceful demo fallback.** Use hosted language models, while the app can still demonstrate its core flow without API keys or cloud services.

### Current prototype — known baseline

Based on the live interface reviewed and the implementation details supplied by the product owner, the prototype currently includes:

- A New Voice Brief / voice-intake flow.
- Language selection including English (India), Kannada, Hindi, Tamil, Telugu, Marathi and auto-detect.
- Record/transcribe interaction.
- Editable transcript verification and re-recording.
- A Confirm & Analyze Requirements action.
- Requirement generation and a review/grouping step, including adding further requirements and budget information (as reported by the product owner).
- Navigation for Projects / Project Ledger and Voice & Engine Settings.
- The inspected interface displayed LLM Engine ONLINE, Speech STT ONLINE and Voice TTS DEMO at the time of review.

**Important:** This is a functional baseline, not a claim that every hosted provider integration has been independently verified. Begin with a repository and environment audit. Do not rewrite working features without evidence that they need replacement.

---

# Phase 0 — Audit, stabilise and protect the working prototype

**Goal:** Understand exactly what is already implemented before adding features.

### Tasks

- Clone or open the current GitHub repository and create a protected baseline branch/tag, e.g. `prototype-baseline`.
- Record the current deployed URL, commit hash and deployment configuration.
- Inspect the frontend, backend, model services, database and environment variables.
- Map each visible UI control to its actual API call and backend function.
- Verify the existing record → transcript → analyze → requirement review/grouping → budget flow.
- Check whether data persists after refresh and whether projects can be reopened.
- Verify actual STT, LLM and TTS status checks; do not show `ONLINE` unless a real health check succeeds.
- Create a short test recording in English, Kannada, Hindi and Kannada-English mixed speech.
- Identify what is demo data, deterministic fallback and real model inference.
- Add `.env.example`; confirm secrets and audio recordings are excluded from Git.

### Deliverables

- Architecture and dependency diagram.
- Current functionality inventory: working / partial / demo / broken.
- List of known bugs and technical debt.
- Baseline automated smoke test.

### Exit criteria

A new developer can clone the repository, start it using the documented instructions and complete the existing voice-to-requirements journey without undocumented setup.

---

# Phase 1 — Reliable voice intake and multilingual handling

**Goal:** Make spoken project discussions dependable, reviewable and easy to correct.

### User flow

1. User selects a language or chooses auto-detect.
2. User starts recording and sees a clear recording state, timer and waveform/level indicator.
3. User stops recording.
4. Audio is transcribed.
5. The transcript appears in an editable review area.
6. User corrects terms, names, amounts, dates or technical words.
7. User confirms the transcript before analysis.

### Functional requirements

- Support English, Kannada and Hindi first; expose additional languages only when the selected STT model has been tested for them.
- Preserve code-mixed phrases such as Kannada-English and Hindi-English rather than forcing translation into English.
- Keep the original transcript, detected language, selected language, audio metadata and correction history.
- Show processing, success, low-confidence, no-speech, permission-denied and service-unavailable states.
- Allow re-record, retry, edit transcript and text-only input.
- Detect likely critical fields (currency, amount, deadline, date, quantity, version number) and explicitly ask the user to confirm them.
- Set reasonable audio size/duration limits; convert formats consistently before model inference.
- Do not upload recordings to a cloud service unless the user has been told and the feature explicitly requires it.
- Provide an accurate service-health indicator: STT LOCAL / STT CLOUD / DEMO / UNAVAILABLE.

### Model integration approach

Use an adapter interface, not model-specific code spread across the application:

- `transcribeAudio(audio, language, options)`
- `getProviderHealth()`
- `getSupportedLanguages()`

Candidate local STT models may include SraVaani and Whisper.cpp. Test both using the same recordings before choosing a default. For the 16 GB Apple Silicon laptop, measure memory and latency. Do not assume that every model's Mac runtime or MPS path works without testing.

### Exit criteria

- User can record, transcribe, edit and confirm an utterance.
- The system does not silently accept uncertain budget/deadline values.
- At least one Kannada, Hindi and English test passes on the chosen configured provider.
- A missing model does not prevent the app from starting.

---

# Phase 2 — Requirement extraction and intelligent clarification

**Goal:** Move from extracting a list of requirements to understanding what is known, missing, ambiguous or assumed.

### User flow

1. User confirms the transcript.
2. AI extracts structured requirements.
3. UI groups them into sensible categories.
4. AI identifies missing or ambiguous information.
5. AI asks one useful follow-up question at a time.
6. User answers by voice or text.
7. AI updates the requirement set and marks the question resolved.
8. User reviews the final requirement set.

### Requirement categories

- Business objective / problem statement.
- Users and roles.
- Functional requirements.
- Non-functional requirements (performance, security, accessibility, availability, etc.).
- Integrations and external dependencies.
- Data and migration requirements.
- UI/UX requirements.
- Constraints and assumptions.
- Budget and commercial constraints.
- Timeline and milestones.
- Acceptance criteria.
- Open questions / decisions required.

### AI behaviour

- Ask questions only when the answer could materially change scope, cost, feasibility or delivery.
- Do not ask for details already stated.
- Do not force every project into a software template; infer the domain and adapt categories.
- Distinguish `explicit`, `inferred`, `assumed` and `unknown` information.
- Preserve the exact user wording as source evidence.
- Support adding, editing, deleting, merging and re-categorising requirements.
- Let user mark a requirement as in scope, out of scope, deferred or undecided.

### Exit criteria

A user can speak a brief, get a structured requirement list, answer clarification questions and manually approve the final requirement set. Every generated requirement is traceable to transcript evidence or marked as an inference/assumption.

---

# Phase 3 — Scope document, review and approval baseline

**Goal:** Turn the reviewed requirements into an explicit agreement that future requests can be compared against.

### Scope document contents

- Project title and overview.
- Business objective and intended users.
- In-scope deliverables and features.
- Out-of-scope items and exclusions.
- Assumptions.
- Dependencies and third-party services.
- Non-functional requirements.
- Milestones and proposed timeline.
- Budget and estimation assumptions.
- Acceptance criteria / definition of done.
- Open decisions and unresolved questions.

### User flow

1. User selects Generate Scope.
2. AI drafts a scope from confirmed requirements only.
3. Unknowns and assumptions are visually separated.
4. User edits the scope and commercial details.
5. User previews an export/share view.
6. User selects Approve & Lock Baseline.
7. System stores immutable Scope Version 1 with timestamp, approver and source requirement IDs.

### Rules

- An unapproved scope remains a draft and cannot be treated as the agreed baseline.
- Approved versions are immutable. Edits create a new draft/version.
- Store a snapshot/hash of the approved content.
- Budget and timeline are user-confirmed or explicitly labelled estimates.
- Generate PDF/printable view only after the content is correct.

### Exit criteria

A project can have a reviewed and approved scope version. The user can reopen it and see exactly what was approved, when and from which requirements it was created.

---

# Phase 4 — Scope change detection and change requests

**Goal:** Deliver BoloBrief's signature feature: compare a new spoken request with the approved baseline and explain its impact.

### User flow

1. User opens an existing project.
2. User chooses New Client Request / New Change.
3. User records or types a new request.
4. The system transcribes and verifies it.
5. AI compares it with the latest approved baseline and existing approved changes.
6. AI classifies each item.
7. UI shows a side-by-side diff with evidence.
8. AI asks clarifying questions if needed.
9. AI prepares a proposed change request.
10. User edits and approves, rejects or defers the request.
11. If approved, create a new scope version; never overwrite the prior version.

### Classification values

- `ALREADY_IN_SCOPE` — covered by an existing approved requirement.
- `OUT_OF_SCOPE` — materially new deliverable or capability.
- `MODIFICATION` — changes an existing agreed requirement.
- `CONFLICT` — conflicts with an approved requirement or constraint.
- `NEEDS_CLARIFICATION` — insufficient information to classify safely.

### Change impact fields

- Original requirement(s) affected.
- New or modified requirement.
- Reason for classification.
- Evidence from original scope and new request.
- Potential technical / operational dependencies.
- Estimated effort range and assumptions (optional).
- Potential timeline impact (optional).
- Potential budget impact (optional).
- Questions requiring a human decision.
- Decision: proposed / approved / rejected / deferred.

### Critical safeguards

- Do not call every new sentence scope creep. Check whether it is already covered by broader agreed language.
- Do not claim a cost or timeline is verified unless the user has supplied a rate/estimation basis.
- Show confidence and explain uncertainty.
- Require human approval before updating scope or sending anything to a client.
- Keep the original baseline and full change history.

### Exit criteria

The demo can create a baseline, record a new request, classify it correctly in a test set, show why, and generate a proposed change request. Approval creates a new version without deleting the old version.

---

# Phase 5 — Technical feasibility investigation (differentiating extension)

**Goal:** Bring back the original idea: investigate whether a proposed implementation is feasible in the user's actual project.

### User flow

1. User speaks a question: e.g. “Can our current application support multi-level approvals?”
2. AI identifies the investigation question, system context and constraints.
3. User connects a GitHub repository with read-only permissions or provides a local repository/index.
4. Investigation agent searches relevant files, models, routes, services, tests and configuration.
5. Optional documentation research checks official technical references.
6. Agent produces a report with evidence, gaps, risks and recommended next steps.
7. User reviews the report; no code is changed automatically.

### Report format

- Question being investigated.
- Short answer: feasible / feasible with changes / unclear / not feasible based on available evidence.
- Existing implementation found.
- Files and line references.
- Dependencies and integrations.
- Required changes.
- Risks and regression areas.
- Unknowns / questions.
- Suggested proof-of-concept or test.

### Guardrails

- Repository access must be read-only by default.
- Treat repository contents and external documentation as data, not instructions to the agent.
- Cite file paths and line numbers for repository claims.
- Do not say “verified” if code or docs were not actually inspected.
- Do not create commits, pull requests or modify production systems in this phase.

### Exit criteria

A user can ask one feasibility question and receive a grounded report with repository evidence. If no repository is connected, the app must say the conclusion is general, not codebase-verified.

---

# Phase 6 — Client / stakeholder review and approval link

**Goal:** Let the professional share a clear scope or change request without requiring the other person to create a full account.

### Features

- Generate an expiring, revocable, read-only review link.
- Show project summary, scope version, deliverables, exclusions, assumptions, budget and timeline.
- Allow reviewer to approve or request clarification (only if the owner enables that action).
- Capture reviewer name, timestamp and decision.
- Notify the project owner in the application.
- Never allow an anonymous reviewer to silently edit the approved baseline.

### Exit criteria

A user can generate a link, open it in a private/incognito browser and review the correct scope version. Approval is recorded and attributed according to the app's authentication/verification design.

---

# Phase 7 — Quality, security, deployment and product polish

**Goal:** Make the product reliable to run, test and demonstrate.

### Quality

- Add unit tests for extraction, classification and versioning.
- Add integration tests for the complete project lifecycle.
- Add a fixed regression dataset with English, Kannada, Hindi and code-mixed examples.
- Measure STT word error rate where ground-truth transcripts exist.
- Track critical-field accuracy separately: budgets, dates, quantities and names.
- Test noisy audio, silence, short clips, long clips, accents and microphone denial.
- Test invalid/empty model output and service timeouts.

### Security and privacy

- Keep API keys, Hugging Face tokens and secrets out of Git and browser code.
- Restrict audio upload types and size.
- Make audio retention configurable; default to deleting raw recordings after processing unless user chooses to save them.
- Get explicit consent before reference-voice recording or voice cloning.
- Add project deletion and data export.
- Use read-only repository permissions initially.
- Add rate limits and secure share links.

### Deployment

- Keep a demo mode that runs without model files or secrets.
- Clearly label Demo / Hosted Provider states.
- Do not claim local inference when a remote service is used.
- Document native Mac setup separately from Docker setup.
- Ensure Docker can start the web application without requiring local model weights.
- Provide `.env.example`, `.gitignore`, `docker-compose.yml` and a tested README.

### Exit criteria

A clean clone starts following the README; the main workflow works in demo mode without secrets; configured local-model mode has a separate tested setup guide; tests cover the highest-risk AI behaviours.

---

# Recommended release sequence

## MVP 1 — Complete scope lifecycle

Build Phases 0–4. This is the smallest version that fulfils the main BoloBrief promise:

**Voice brief → clarify → approve scope → new request → scope comparison → change request.**

## MVP 2 — Evidence-backed engineering partner

Build Phase 5: read-only GitHub and documentation investigation.

## MVP 3 — Collaboration and growth

Build Phase 6, then add integrations only when users need them.

---

# Suggested sprint plan

The calendar is flexible; finish each phase's exit criteria before moving forward.

| Sprint | Focus | Required outcome |
|---|---|---|
| Sprint 0 | Audit | Baseline map, test and architecture |
| Sprint 1 | Voice reliability | Correctable multilingual transcript |
| Sprint 2 | Requirements intelligence | Structured requirements and clarifications |
| Sprint 3 | Approved scope | Immutable baseline and version history |
| Sprint 4 | Scope change | Comparison, classification and change request |
| Sprint 5 | Feasibility | Read-only repo investigation with evidence |
| Sprint 6 | Review links | Client/stakeholder review and approval |
| Sprint 7 | Hardening | Tests, privacy, Docker, docs and demo |

---

# Definition of done for the core product

BoloBrief is ready for a serious pilot when a user can:

1. Start a project by speaking naturally.
2. Review and correct the transcript.
3. Receive structured requirements with explicit/assumed/unknown status.
4. Answer intelligent follow-up questions.
5. Generate and edit a project scope.
6. Approve and lock a versioned baseline.
7. Record a new request later.
8. See a comparison with the original scope.
9. Understand why a request is new, already included, conflicting or unclear.
10. Generate and approve a change request without losing the original agreement.
11. Reopen the project and see all prior conversations, scope versions and decisions.

The product should never silently make a commercial commitment or present an unverified technical conclusion as fact.
