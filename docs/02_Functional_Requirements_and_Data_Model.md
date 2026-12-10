# BoloBrief — Functional Requirements, AI Contracts & Data Model

This document turns the roadmap into buildable behaviour and data structures. It is intended to be copied into an IDE agent or used as an engineering specification.

---

## 1. Current release requirements

- **Review a client brief.** Capture a corrected transcript or typed request, extract project requirements, and review missing deliverables, ownership and dependencies. Each open finding has a checklist item and a question; use verbatim evidence when available. Preserve project scope approval, history, and decisions against the latest approved baseline.
- **Check a renovation quote.** Accept corrected bathroom site notes and optional pasted quote text. Check areas, measurements, removal, tile and installation materials, disposal, surface preparation, exclusions, labour and schedule. Cite the checklist item and relevant excerpts from both sources. Differences in wording are prompts for review.
- **Confirm and draft.** A contractor enters agreed details and chooses to save them. Draft generation uses those answers and preserves unanswered items as open questions. Contractors can edit and save the draft independently. A draft carries no approval. Explicit confirmation is required for prices and commitments.
- **Shared capture.** Support microphone input through the configured transcription provider plus direct text entry. Preserve source text where captured, allow correction, and label samples. Keep existing project IDs and saved reviews accessible.

The renovation API uses `workflow_reviews.id` as the record ID, scoped by `workflow_id`. Records store original and corrected notes where available, optional quote text, language, demo status, findings, confirmations, an editable draft and a revision. The project lifecycle continues to use its existing IDs and per-project records. See [architecture](ARCHITECTURE.md) for implemented endpoints and storage.

## Original client-project specification

The original project workflow requirements and proposed contracts follow for historical context. The current contract is documented in [architecture](ARCHITECTURE.md) and the source routes and schemas.

## 2. Functional modules

### Module A — Project workspace

Required fields:
- Project ID.
- Project title.
- Description / objective.
- Project type or domain.
- Professional role / context (optional).
- Stakeholder / client label (optional).
- Preferred language.
- Currency (default INR, editable).
- Status: draft, requirements_review, scope_draft, approved, active, completed, archived.
- Created and updated timestamps.

Actions:
- Create project.
- Open project.
- Rename / archive / delete project.
- View recent activity.
- View current approved scope version.

### Module B — Voice brief and transcript

Required UI states:
- Idle.
- Permission requested.
- Recording.
- Recording paused (if supported).
- Uploading / processing.
- Transcript ready.
- Low confidence / confirmation required.
- Failed / retry available.

Required fields:
- Conversation ID.
- Project ID (nullable for initial brief).
- Audio reference (optional; do not retain by default).
- Transcript text.
- Language selected.
- Language detected.
- STT provider and model version.
- Confidence metadata, if actually supplied by provider.
- Critical field candidates.
- User-corrected text.
- Created timestamp.

Behaviour:
- Record from browser microphone.
- Stop recording explicitly.
- Display duration and processing state.
- Transcribe using selected provider.
- Display editable transcript.
- Allow re-record and manual text input.
- Ask user to verify currency, amounts, deadlines, dates and quantities.
- User confirms transcript before AI extraction.

Do not create artificial confidence percentages if the STT model does not provide meaningful confidence data. Use qualitative states such as “Please verify this amount” when uncertain.

### Module C — Requirement extraction

Each requirement should have:

```json
{
  "id": "req_001",
  "category": "functional",
  "title": "Customer login",
  "description": "Customers can create accounts and sign in.",
  "priority": "must",
  "status": "proposed",
  "certainty": "explicit",
  "source_quote": "Customers should have their own accounts.",
  "source_conversation_id": "conv_001",
  "acceptance_criteria": [],
  "assumptions": [],
  "depends_on": [],
  "created_at": "ISO-8601"
}
```

Allowed categories:
- business_objective
- user_role
- functional
- non_functional
- integration
- data_migration
- ui_ux
- security
- performance
- constraint
- budget
- timeline
- acceptance_criteria
- open_question

Allowed certainty values:
- explicit — said by the user/stakeholder.
- inferred — logically inferred from statements, but not stated directly.
- assumed — provisional assumption that needs confirmation.
- unknown — not enough information.

Allowed priority values:
- must
- should
- could
- not_planned
- undecided

AI extraction rules:
- Do not transform an assumption into an explicit requirement.
- Preserve source wording and link each requirement to its transcript quote.
- Merge duplicates only when the meaning is equivalent; retain traceability to all source statements.
- If two statements conflict, create a conflict to resolve rather than silently choosing one.
- If the project is not software-related, adapt categories instead of inventing technical sections.

### Module D — Clarification engine

The AI should prioritise questions that materially affect:
- Deliverables.
- User roles and permissions.
- Integrations.
- Data handling.
- Security or compliance.
- Acceptance criteria.
- Budget.
- Timeline.
- Technical feasibility.

Question rules:
1. Ask one question at a time.
2. Ask only what is missing or ambiguous.
3. Do not repeat resolved questions.
4. Prefer a concrete question over generic “tell me more”.
5. Provide examples only when they help the user answer.
6. Accept voice or text answers.
7. Show which requirement the answer updates.
8. Allow “not decided yet” and record it as open.

Example:

AI: “Which payment provider should the website use?”

User: “Razorpay.”

AI: “Should refunds be handled through the same payment integration?”

The engine should stop when the remaining unknowns are non-blocking or the user explicitly chooses to proceed with assumptions.

### Module E — Scope document and approval

Scope document structure:
1. Project overview.
2. Objective and intended users.
3. In-scope deliverables.
4. Out-of-scope items.
5. Functional requirements.
6. Non-functional requirements.
7. Integrations and dependencies.
8. Assumptions.
9. Milestones and timeline.
10. Budget and estimation basis.
11. Acceptance criteria.
12. Open decisions.

Approval model:
- Draft scope can be edited.
- User must explicitly approve.
- Approved scope is immutable.
- Changes to approved content create a new draft version.
- Only an approved change request can create a new approved baseline.
- The old baseline remains available.

### Module F — Scope comparison

Input:
- Latest approved scope version.
- New transcript / new request.
- Previously approved change requests.

Output schema:

```json
{
  "classification": "OUT_OF_SCOPE",
  "summary": "The request adds multi-vendor functionality.",
  "items": [
    {
      "new_item": "Seller dashboards",
      "classification": "OUT_OF_SCOPE",
      "related_baseline_requirement_ids": [],
      "reason": "No seller-facing dashboard is included in the approved scope.",
      "evidence": ["scope version 1.0: In-scope deliverables"],
      "confidence": "medium",
      "clarification_needed": true
    }
  ],
  "questions": [
    "Will sellers receive payments directly or through the platform?"
  ],
  "impact": {
    "effort": null,
    "timeline": null,
    "budget": null,
    "assumptions": []
  },
  "recommended_action": "PREPARE_CHANGE_REQUEST"
}
```

Allowed classification values:
- ALREADY_IN_SCOPE
- OUT_OF_SCOPE
- MODIFICATION
- CONFLICT
- NEEDS_CLARIFICATION

Comparison rules:
- Compare semantic meaning, not exact word matching.
- A new phrase may already be covered by a broad approved deliverable.
- A request that changes the quality/quantity of an existing feature may be a modification, not a wholly new feature.
- A conflicting request must be flagged.
- Low-confidence comparison must become NEEDS_CLARIFICATION.
- Always show the baseline excerpt and new request excerpt.
- Do not auto-update the baseline.

### Module G — Change request

Fields:
- Change request ID.
- Project ID.
- Baseline scope version ID.
- Original requirement references.
- New / modified requirements.
- Reason for change.
- Impacted functionality.
- Dependencies and risks.
- Effort estimate and estimate basis (optional).
- Timeline impact and estimate basis (optional).
- Budget impact and estimate basis (optional).
- Open questions.
- Status: draft, submitted_for_review, approved, rejected, deferred.
- Created and decided timestamps.

Actions:
- Generate draft.
- Edit draft.
- Approve / reject / defer.
- Export or share.
- If approved, generate a new scope version and preserve history.

### Module H — Technical feasibility investigation (later phase)

Question types:
- API / library capability.
- Existing architecture compatibility.
- Database/schema impact.
- Authentication/authorization impact.
- Performance/scalability impact.
- Backward compatibility.
- Security implications.
- Testing/regression impact.

Report must include:
- Question and constraints.
- Conclusion: feasible / feasible with changes / unclear / not feasible based on evidence.
- Repository files and line ranges.
- Documentation sources.
- Dependencies.
- Required code areas.
- Risks and unknowns.
- Suggested proof-of-concept.

Repository access should be read-only by default. If no codebase is connected, label output “general analysis — not verified against your repository”.

## 3. Suggested database model

Use SQLite initially. Normalise project, conversation, requirement and scope data. Keep immutable scope snapshots.

### Tables

**projects**
- id (PK)
- title
- description
- domain
- professional_context
- preferred_language
- currency
- status
- created_at
- updated_at

**conversations**
- id (PK)
- project_id (FK, nullable for initial brief)
- transcript_original
- transcript_corrected
- selected_language
- detected_language
- stt_provider
- stt_model
- audio_path (nullable; default null after processing)
- created_at

**requirements**
- id (PK)
- project_id (FK)
- category
- title
- description
- priority
- status
- certainty
- source_quote
- source_conversation_id (FK)
- created_at
- updated_at

**clarification_questions**
- id (PK)
- project_id (FK)
- requirement_id (FK, nullable)
- question
- answer
- status
- source_conversation_id (FK, nullable)
- created_at
- resolved_at

**scope_versions**
- id (PK)
- project_id (FK)
- version_number
- content_json
- content_hash
- status (draft / approved / superseded)
- approved_by
- approved_at
- created_at

**change_requests**
- id (PK)
- project_id (FK)
- baseline_scope_version_id (FK)
- request_conversation_id (FK)
- comparison_json
- proposed_scope_json
- status
- decision_note
- created_at
- decided_at

**investigations** (later phase)
- id (PK)
- project_id (FK)
- question
- repository_reference
- report_json
- status
- created_at

## 4. Suggested API contract

- `POST /api/projects` — create project.
- `GET /api/projects` — list projects.
- `GET /api/projects/:id` — project detail and latest scope.
- `PATCH /api/projects/:id` — update project metadata.
- `POST /api/conversations/transcribe` — transcribe uploaded audio.
- `POST /api/conversations/:id/confirm` — save corrected transcript.
- `POST /api/projects/:id/extract-requirements` — extract requirement structure.
- `POST /api/projects/:id/clarifications` — generate next question.
- `POST /api/projects/:id/clarifications/:questionId/answer` — save answer.
- `PATCH /api/requirements/:id` — edit requirement.
- `POST /api/projects/:id/scope/draft` — generate scope draft.
- `POST /api/projects/:id/scope/:versionId/approve` — approve baseline.
- `POST /api/projects/:id/change-requests` — create new request.
- `POST /api/change-requests/:id/analyze` — compare with baseline.
- `POST /api/change-requests/:id/approve` — approve proposed change.
- `POST /api/change-requests/:id/reject` — reject change.
- `POST /api/projects/:id/investigations` — create feasibility investigation (later phase).
- `GET /api/health` — service status.

Use schema validation for all inputs and typed error codes for recoverable failures.

## 5. Model/provider architecture

Use adapters so the app can switch providers without changing the product workflow.

Suggested interfaces:

```js
// STT
transcribe({ audioBuffer, mimeType, language })

// LLM
extractRequirements({ transcript, projectContext, language })
createClarification({ requirements, answers, projectContext, language })
generateScope({ requirements, projectContext, language })
compareScope({ approvedScope, newRequest, priorChanges, language })

// TTS
synthesize({ text, language, voice })

// Provider status
healthCheck()
getCapabilities()
```

Do not hard-code model names into UI components. Keep provider settings in backend configuration.

Hosted LLM model choices should be evaluated against current provider models, language quality, latency and cost. Speech model choices such as SraVaani, Whisper.cpp, DhVaani or other Indic TTS models are separate and must be tested for runtime compatibility, language quality and licensing before integration.

## 6. AI prompt contracts

### Requirement extraction system instruction

“You are a requirements analyst. Extract only information supported by the supplied transcript and project context. Return valid JSON matching the schema. For every requirement, preserve a short source quote. Mark certainty as explicit, inferred, assumed or unknown. Do not invent budget, deadlines, providers, features or acceptance criteria. Identify contradictions and missing information separately. Use the user's preferred language for questions and explanations, while preserving technical terms.”

### Clarification system instruction

“You are conducting a focused requirements clarification. Ask one question at a time. Ask only about material gaps or ambiguity. Do not ask for information already supplied. Prioritise questions that affect scope, security, integrations, acceptance, cost or timeline. If the user does not know, record an open decision rather than guessing.”

### Scope generation system instruction

“Generate an editable project scope from confirmed requirements only. Separate confirmed facts, assumptions, exclusions and open questions. Do not turn suggestions into commitments. Budget, timeline and effort must include their source or estimate basis. Return structured JSON.”

### Scope comparison system instruction

“Compare the new request to the latest approved scope and approved change history. Classify each item as ALREADY_IN_SCOPE, OUT_OF_SCOPE, MODIFICATION, CONFLICT or NEEDS_CLARIFICATION. Use semantic comparison, cite the relevant baseline excerpt and explain the reason. Do not label an item out of scope merely because the words differ. Do not invent cost or timeline impact. If evidence is insufficient, ask a clarification question. Never update the approved scope automatically.”

## 7. Non-functional requirements

- Voice interface usable on modern desktop and mobile browsers.
- Clear recording and processing states.
- Transcript correction before any commitment.
- Persistent data after reload.
- Project data isolation by owner if authentication is introduced.
- No secret keys in frontend bundles or Git.
- Explicit audio-retention setting.
- Request-size and duration limits.
- Graceful provider timeouts and retries.
- Structured logs without storing raw sensitive audio unnecessarily.
- Accessible keyboard controls and text fallback.
- Docker demo mode that starts without model weights or secrets.

## 8. Core test scenarios

1. English brief with clear budget and deadline.
2. Kannada brief with technical English terms.
3. Hindi-English mixed brief.
4. Transcript mishears ₹80,000 as ₹18,000 — user must correct it.
5. Missing payment provider — AI asks one relevant question.
6. Duplicate requirements — merge while preserving source references.
7. Contradictory timeline statements — surface a conflict.
8. No approved baseline — scope comparison must be blocked or clearly marked as preliminary.
9. New request already covered by baseline — classify ALREADY_IN_SCOPE.
10. New feature not covered — classify OUT_OF_SCOPE with evidence.
11. Existing feature needs more capacity — classify MODIFICATION.
12. New request conflicts with agreed constraint — classify CONFLICT.
13. Ambiguous request — classify NEEDS_CLARIFICATION.
14. Approved change — create new scope version without deleting the old one.
15. Hosted LLM provider unavailable — app remains usable in demo mode.
16. STT unavailable — text input fallback works.
17. TTS unavailable — visible response still works.
18. Audio permission denied — show instructions and fallback.
19. Docker startup without `.env` — main screen loads.
20. Client review link — correct scope version is displayed.

---

## 9. Definition of done

A feature is complete only when:
- The UI action is connected to a real backend/API action.
- Loading, success, empty and error states exist.
- Data is persisted when required.
- Critical AI output is schema-validated.
- A test covers the main behaviour and an error case.
- It is documented.
- No unsupported claim is shown as verified.
