# Spot the Gap requirements and review data

This specification describes the target upgrade. Consult [architecture](ARCHITECTURE.md) for today’s endpoints and [implementation status](IMPLEMENTATION_STATUS.md) for evidence of completed work.

## Five ways to start

| Homepage action | Homepage copy | Proposed destination |
|---|---|---|
| Prepare or check a quote | Turn a client conversation or draft into an itemised quote. See what’s included and what still needs agreement. | Shared workspace, new `project-quote` handler with prepare/check modes |
| Check a delivery | Compare what was ordered with what arrived. Flag shortages or damage and draft a message to the supplier. | Shared workspace, existing `supplier-delivery` |
| Plan what to reteach | Share a lesson goal and anonymised observations. Get a suggested activity and a question to check understanding. | Shared workspace, existing `lesson-learning-gap` |
| Compare interview accounts | Review what each person said, where details differ, and what needs clarification. | New `interview-accounts` handler with a seeded fictional case |
| I’m not sure where to start | Describe the situation. The app suggests a workflow or starts a general review. | Blank Auto intake, with a `general` choice |

Keep `client-brief`, `renovation-quote` and `renovation-scope` available to saved reviews and explicit legacy calls. Distinguish a quote’s intended commercial output from a request to compare a change with an approved project scope. Resolve a bathroom checklist request to its appropriate specialist. Treat profession as context only. A developer pricing a job and a contractor counting delivered items should reach quote and delivery respectively.

## Specialist contracts

Every registry entry declares a stable ID and schema version, purpose, examples, exclusions, accepted source roles, minimum inputs by mode, permitted tool names, output schema, and follow-up/stop conditions. The coordinator validates the selection and dispatches to the registered function. Typed returns are `clarification-needed`, `more-input-needed` or `review-ready` with an editable draft when applicable.

| Workflow | Source and reasoning requirements | Deterministic tools and output |
|---|---|---|
| Quote | Start from notes alone or compare with a supplied draft. Ask which party owns materials, revisions or travel when relevant. Require the draft for a claim comparing notes to a draft. | Quote line validator, calculator, bathroom/renovation checklist when relevant, optional project baseline lookup, quote renderer. Show client/project, deliverables, pricing, responsibilities/exclusions, schedule/payment, open questions and acceptance. |
| Delivery | Review order/invoice and receiving rows side by side. Suggest matches from speech, text or pasted lines. Confirm item, unit, count, package conversion and condition. Ask for the missing side of a comparison. | Count reconciler and report renderer. Keep confirmed shortage, excess and damage within the received count traceable to rows. Save both editable discrepancy report and supplier message. |
| Lesson | Require an objective plus anonymised observed work. Cite the observation for each tentative interpretation. If two misconceptions explain it, ask a discriminating question. A supported objective can yield no gap. | Source lookup and editable lesson output. Provide an activity and check-for-understanding question, preserve teacher edits, and keep conclusions limited to the lesson evidence. |
| Interviews | Load the fixture by case ID. Show each speaker, interview reference, original wording, interview timestamp and separately claimed event time/day, including uncertain precision. Ask what event each mention describes. | Case-scoped excerpt lookup, link proposal, explicit reviewer decision, append-only history and comparison view. Label every case view and output fictional. The system leaves credibility, guilt and disputed links to human review. |
| General | Use the supplied account with optional references. Ask for the desired outcome or standard when it changes the review. Offer a specialist route as new evidence clarifies the intent. | Source lookup and checklist. Show what is clear, what appears missing or inconsistent in the supplied material, limits and the next question. Carry sources and answers forward. |

### Quote calculations and readiness

Store currency and decimal amounts explicitly. Use integer minor units for monetary totals and decimal-safe quantity/rate calculations with an explicit currency rounding rule. Separate currencies and recurring periods. Each line keeps the pricing basis, quantity/unit or hours, rate, billing period where applicable, confirmation status, assumptions and source references.

| Basis | Calculation and open items |
|---|---|
| Fixed fee | Use the confirmed agreed line fee once. |
| Unit rate | Confirmed quantity × unit rate. Two visits at ₹4,500 make ₹9,000. “Client supplies parts” belongs in responsibilities. Confirming included travel changes the inclusion text. Unpriced extra travel stays open. |
| Hourly | Confirmed hours × rate. An hourly rate with unknown hours appears with “effort to be agreed” and stays out of the priced subtotal. |
| Recurring | Show the agreed charge per billing period separately, including any confirmed multiplier. Require the term before projecting a contract total. |

Label subtotals with which lines they include. Distinguish zero from missing. Keep taxes, fees and exemptions open until supplied. Make revision rounds a question for three design concepts, and choose checks appropriate to software, design, installation, maintenance and consulting. Let users edit lines, preview, print or copy. Require the user to resolve commercial blockers and choose “Ready to send”. That action prepares the draft. Delivering it remains a separate user action.

### Delivery rules

For confirmed identical units, shortage = max(ordered − received, 0), excess = max(received − ordered, 0), undamaged = received − damaged. Reject negative quantities and damage exceeding received. Unknown condition stays unknown. A missing count requires confirmation before interpreting it as zero. With 24 ordered, 20 received and two damaged, show four short, two damaged and 18 undamaged. Keep duplicated matches, mismatched units and unknown pack sizes open. Support the prior pipe-delimited representation when reopening records.

### Fictional case and lesson fixtures

Seed at least two attributable interviews. One speaker recalls a departure “around eight”, the other a call “just after eight”. Present both excerpts and ask which day and event each describes. Save the reviewer’s choice to confirm, reject or leave the link open. A repeated request must create one decision. Preserve decision history on reopen. Real case intake is a separate deployment requiring case-level authorisation, audit history, retention controls and an authorised environment.

For a lesson fixture, use the objective “Compare unit fractions” and the observation “1/8 is larger than 1/6 because 8 is bigger.” Check whether the learner is applying whole-number order or imagining different-sized wholes. Ask the learner to draw sixths and eighths of two equal strips and explain which piece is larger. Keep both interpretations tentative until the teacher collects that evidence.

## API and agent handoffs

Extend `POST /api/find-missing` and its workflow catalog and read endpoints. Retain the existing `{ review }` response. Support existing text-only requests and snapshot reads throughout the rollout. Introduce new fields additively with Zod schemas and fixture tests.

| Proposed record or message | Fields and invariants |
|---|---|
| Review request | Existing `input`, `selectedUseCaseId`, `language`, `originalTranscript`, `references[]`, `reviewId`, `revision`, `requestId`. Extend with typed workflow inputs and explicit actions for confirming rows or link decisions. Resolve project/version ownership and allowed case IDs server-side. |
| Source | Stable source ID, type/role, original and corrected text when applicable, revision, optional page/row or speaker/interview metadata, sample label. Bind excerpts to an immutable snapshot or source revision. |
| Route | Selected/active workflow, explicit/Auto/general, reason, evidence ID or reference cue, optional alternatives or one question. On an explicit mismatch show the alternative and wait for a switch. Keep the active workflow for ordinary follow-ups. |
| Finding | Stable finding ID, status (`missing`, `ambiguous`, `conflicting`, `unverified`), issue, what was checked, why it matters, source ID plus exact excerpt or reproducible calculation, and next question/action. A missing item may cite a named checklist and scope of the sources searched. |
| Confirmed decision | Finding/line/link ID, workflow, answer or decision, source revision, user attribution and timestamp. Distinguish open, answered and needs reconfirmation. Exclude decisions scoped to a different workflow when recalculating. |
| Validated output | Typed quote lines and totals, delivery rows/report/message, lesson activity/check, interview link states/history, or general summary. Keep generated and user-edited drafts separately and flag when new evidence affects an edit. |
| Provider execution | Execution mode, provider/model when used, schema version and outcome. Label sample transcripts separately from sample analysis. Show the limits of deterministic checklist output. Keep credentials and raw provider errors out of saved records. |

Validate input before routing and model output before returning it to a caller. Check unique IDs, allowed workflow and tool names, source ownership and exact excerpts, calculation inputs, accepted reference roles and decision transitions. Reject unsupported findings after one correction. On failure retain the prior saved state. Treat pasted documents and prior model responses as evidence only. The coordinator supplies tool arguments and application code controls writes.

## SQLite compatibility and approvals

- Extend the JSON state in `missing_reviews` with `schemaVersion`, typed output, source revisions, route reason, scoped decisions and draft metadata. Default absent arrays and versions on read. Retain raw legacy input, original IDs, draft text and sample flags. Preserve unknown legacy provenance as unknown.
- Store fictional case templates with versioned, immutable speaker/interview/excerpt identifiers. Persist the template version and source snapshot with each review so future seed edits cannot change old evidence. Append reviewer decisions transactionally to the review’s history with the same request replay and revision checks used by `missing_review_requests`.
- Keep `workflow_reviews` for dedicated bathroom links. Keep `projects`, `conversations`, `messages`, `requirements`, `scope_versions`, `change_requests`, `investigations`, `review_links` and `review_responses` under the existing project API. A quote may link to a project and an exact approved version. Resolve the version on the server and retain that ID in the comparison.
- Preserve conflict, already included, outside scope, modification and needs-clarification classifications. Historical versions may be inspected. Before committing a change, verify the baseline is still current, request human approval and create a new version in one transaction. Preserve reject/defer and stakeholder response history.
- New clients send a revision and request ID for every mutation. A stale revision or reused ID with a different payload yields a conflict. Keep model calls outside the write transaction. The write rechecks the revision and replay key, then commits once. Extend existing delete/export semantics deliberately and test them with migrated fixtures.

The migration rehearsal and end-to-end fixtures are in the [release plan](01_Phase_by_Phase_Roadmap.md).
