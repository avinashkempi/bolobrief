# Spot the Gap release plan

**Find what’s missing before you act.** A review starts with spoken or typed material and shows the evidence behind each follow-up. Implementation and verification dates belong in [implementation status](IMPLEMENTATION_STATUS.md).

## Current plan for a shared review

1. Route new reviews directly to one gap check. Evaluate missing details, ambiguous statements, conflicting claims and evidence across the supplied notes and optional references.
2. Update the homepage, navigation, intake, samples and results to use the same language for everyone. Keep transcript corrections, source excerpts and saved answers in the shared workflow.
3. Keep saved review URLs, existing project and approval IDs, and stakeholder links working. Limit specialist presentation to previously saved results and retain explicit API contracts for compatibility.
4. Verify equivalent inputs with varied terminology, multilingual intake, evidence and follow-ups, saved records, and desktop and mobile flows. Record hosted, offline and browser checks in implementation status.

## Previous release plan

## Starting point

| Existing entry or service | What the code does today | Upgrade path |
|---|---|---|
| `/projects`, `/projects/:id/scope`, `/projects/:id/changes/new`, `/review/:token` | Conversations collect requirements. Approval locks a version. Change analysis records a baseline ID and checks it again at approval. Review links reference saved scopes. | Keep these entry points, IDs, exports, review links and version ledger. Open the project workspace from a quote when the user wants a brief, approved-scope comparison or change request. |
| Bathroom review and renovation scope | The dedicated bathroom route stores notes, checklist answers and drafts in `workflow_reviews`. The shared registry also runs bathroom and broader renovation checks. | Keep both legacy workflow IDs readable and callable. Reuse their checks when preparing a relevant quote. Add pricing across trades. |
| `/find-missing/:id?` | `findMissing(request)` handles explicit/Auto routing, clarification, references, draft edits and SQLite revisions. The registry contains five specialist IDs. General review is a separate fallback. | Extend this coordinator. Publish the five homepage actions separately from the internal handlers and legacy catalog. |
| Delivery, lesson and general review | Delivery matches confirmed pipe-delimited rows. Lesson uses an objective and observations. General review offers a limited evidence checklist. | Add typed rows, richer decisions and editable specialist outputs. Keep old reviews readable. |
| Interview accounts | This checkout has no case model or comparison handler. | Build a complete, seeded fictional case, including decisions and history. |

## Delivery sequence

| Phase | Implementation work | Exit check |
|---|---|---|
| 0. Establish compatibility | Run the existing API and client suites on isolated data. Capture legacy project v1/v2, change, stakeholder token, dedicated bathroom review and shared review fixtures before schema changes. Record current provider modes. | Reopen each fixture by its original URL. Exercise the same calls after the upgrade and compare IDs, approved content, citations and history. |
| 1. Connect hosted inference | Use the server-side Groq/Gemini adapter and numbered key configuration described in setup. Test auth rejection, quota cooldown, provider recovery, malformed output, correction, and credential-free startup. | Mocked adapters pass through normal orchestration. Before live release run the opted-in smoke independently with each provider and record which model served it. [Setup](../README.md#hosted-inference) |
| 2. Extend the coordinator | Add versioned workflow metadata, typed source roles, route reason, active finding, stable decisions and output schemas. Adapt existing snapshots at read time. Separate the homepage catalog from internal workflow IDs. Implement explicit selection, Auto, one routing question, general review and manual switching. | Through `POST /api/find-missing`, compare explicit and Auto outcomes, replay a request, reject a stale write, switch with the original source intact and reopen a pre-upgrade review. |
| 3. Implement quote and delivery | Add typed quote lines, decimal-safe totals, responsibilities and open charges. Use bathroom checks conditionally. Bind project comparisons to a selected approved version. Add confirmed delivery matches and a discrepancy report alongside the supplier draft. | The pricing and delivery examples below pass through Express, including missing fields, ambiguous units, edited drafts and reopen. |
| 4. Implement lesson, interview and general | Ground lesson inferences in observations. Store editable teacher outputs. Seed a fictional case and record each link decision. For general review show the supplied standard, supported facts and next question. | Run the lesson, interview and general scenarios through the API. Reopening reproduces sources, decisions and outputs. Pass phases 2–4 before redesigning the screens. |
| 5. Redesign the React experience | Update shared components and tokens first. Adapt the home catalog, review workspace, result editors, project navigation, browser metadata, generated documents, demos and empty states. | Walk all five entries on desktop and a narrow phone in both themes. Complete a real save, follow-up and reopen. Check keyboard use, an unavailable mic, a corrected multilingual transcript and labelled samples. |
| 6. Release the upgrade | Run the complete suites and production build. Rehearse on a copy of a pre-upgrade database. Back up SQLite consistently before deployment. Rehearse restoring that backup with the previous app version. | Record commands, versions, observed results, provider modes and remaining limitations. Verify stakeholder links, scope history and both review stores after migration. |

## How the agents work together

The orchestrator is the existing Express service calling a registry of JavaScript handlers. Each handler can ask a hosted model to interpret language. A request invokes only the steps it needs. This keeps a delivery count functional without a model and lets the teacher or reviewer inspect the evidence behind an inference. The provider orchestrator in `ai-orchestrator.js` continues to handle availability and schema correction. It does not choose the user’s task.

| Step and owner | What it receives | What it returns and who acts on it |
|---|---|---|
| Intake and source preparation | Corrected text, language, optional original transcript and mode, selected task, typed references, optional review/revision/request ID | Coordinator stores stable source IDs. Unconfirmed extracted quantities carry a source pointer. The user can correct them before calculation. |
| Router in `review-router.js` | Explicit choice or active workflow, intended output, reference types and sufficient excerpts from the current review, registry purpose/examples | A known workflow ID with reason, a question with plausible choices, or a general-review offer. Explicit choice wins. An apparent mismatch shows a switch. Clear Auto matches are visible and reversible. Unavailable classification exposes the manual picker. |
| Selected specialist | Workflow contract, relevant source IDs/text, language, current answers, pending finding and typed inputs. A project comparison receives its authorised project/version snapshot. | Proposes findings, evidence, needed references, candidate line matches or interpretations and one next question. It can call only the tools declared for its workflow. |
| Evidence and calculation tools | Proposed findings, exact source snapshots, confirmed values and units | Resolve excerpts against cited source IDs, verify required source roles and calculate typed results. Reject fabricated quotes or invalid values. A deterministic checklist may justify a scoped missing-information question. |
| Follow-up and draft | Stable finding ID, user decision, supporting source revision, validated results and any existing authored draft | Apply the answer to that finding, regenerate affected fields and show changed wording. Keep manual edits until the user accepts a replacement. If a reference changes, reopen dependent decisions for confirmation. |
| Coordinator and storage | Validated route, findings, answers, proposed output, current revision and request ID | Commit one revision atomically or return the prior successful review on replay. Keep the last good revision on failure. An explicit project approval uses the existing scope/change APIs. |

A follow-up such as “Travel is included” carries the review ID, revision, request ID, selected travel finding and answer. The coordinator reloads the two confirmed visits and their source references, records the answer, rerenders the inclusion and returns the same ₹9,000 service subtotal. A second submission with the same request ID must have one effect. A workflow switch carries the original input and references, retains attributed history, and calculates fresh findings using answers applicable to the new workflow.

Aim for zero model calls for arithmetic or a saved draft edit, one specialist call for routine interpretation, and one router call when local signals cannot decide. Allow one correction for invalid JSON, schema or evidence. Stop after a usable draft, a question or a recoverable error. Log workflow, provider/model, duration and failure class without raw sources, prompts, secrets or interview wording. Measure route/validation failures and latency by workflow and provider.

## Tool connections and installation decisions

| Tool | Who can use it | Setup and data boundary |
|---|---|---|
| Groq Chat Completions and Google Gemini generateContent | Router and selected reasoning specialist | Server-side HTTPS with Node fetch, Zod outputs and configured keys. Gemini handles text first. Groq may receive task excerpts after the Gemini key pool is quota-limited. Configure only the providers approved for that deployment. [Groq API](https://console.groq.com/docs/api-reference) · [Gemini API](https://ai.google.dev/api/generate-content) |
| Existing STT and TTS | Intake and optional playback | Keep local speech workers and browser playback. Hosted transcription uses Groq Whisper first and Gemini when the Groq key pool is quota-limited. The user reviews corrected text. |
| Source lookup, pricing, quantity reconciliation, SQLite and document rendering | Workflow-specific code, with writes owned by the coordinator | Run in process. Supply named tools with typed inputs and outputs. Quote tools access the current quote and explicitly linked project. Delivery tools see the matched rows. Interview tools load only the seeded case. |
| Existing read-only GitHub/local repository reader | Project feasibility only, on a user-selected repo | Keep scoped read access and optional server-side `GITHUB_TOKEN` for private repositories. No repository access is needed for the five home actions. |
| Optional document extraction | Intake for a supported file type | Ship paste/manual entry first. If adding CSV or text-based PDF, evaluate `csv-parse` or `pdfjs-dist`, pin a tested version and validate file size/type. Retain row/page attribution, display extracted values, and require correction/confirmation. Show paste entry for unsupported/scanned files. [CSV Parse](https://csv.js.org/parse/) · [PDF.js](https://mozilla.github.io/pdf.js/) |

The first release needs the current React, Express, SQLite, Zod and Node runtime. No agent-framework installation, MCP service, vector database or queue is required for these request/response handoffs. Consider a durable workflow runner only if future jobs need to resume independently of a user request. Evaluate any future external tool against a specific workflow, credential scope, data destination, timeout and reproducible test before exposing it. Messages and client documents are prepared for the user to copy, print or share.

## Redesign within the current theme

Use **Find what’s missing** as the homepage heading and **Start a review** as the primary action. The button opens the blank Auto composer with “Tell us what happened and what you’re trying to check.” as its placeholder. Keep Recent reviews and Projects reachable from the homepage and sidebar. Put the four specialist shortcuts below them under **Explore use cases**.

| Surface | Concrete change |
|---|---|
| Home and navigation | Make the generic route the first action and list the specialist shortcuts as compact rows. The interview shortcut opens the seeded fictional case. Use a common saved review list for shared and legacy bathroom reviews. Keep original routes and the stored theme preference. |
| Intake | Adapt `FindMissing.jsx`, `useVoiceIntake` and the transcript editor. Keep voice/text controls, editable transcript, optional pasted references, and labelled sample input visible. Confirm critical values, show the active task and routing reason, and request a comparison reference only when necessary. |
| Review | Use a findings list with an evidence/detail pane on desktop. On mobile expand the source and answer in the selected row. Show the issue, checked material, exact excerpt or calculation, significance, open question and next action. Announce saves and revision conflicts, and preserve input on retry. |
| Result | Quote uses editable lines and print/copy preview. Delivery uses matched order/received rows and editable report/message. Lesson pairs each observation with the activity and check. Interview shows speaker-labelled excerpts, two time fields, link controls and history. General shows what is clear, unresolved and worth asking next. |
| Theme and access | Keep warm paper and ink in light mode, matte obsidian in dark mode, monochrome actions, Instrument Serif headings, Plus Jakarta Sans body and JetBrains Mono metadata. Improve contrast via shared CSS tokens, use status color with text/icons, preserve visible focus and keyboard shortcuts, and test table navigation and phone overflow. [Design rules](../.agent/rules/ui-design-system.md) |

## Release scenarios

1. Start quotes from notes and from a pasted draft. Test a fixed fee, two maintenance visits at ₹4,500, hourly consulting with missing hours, and a recurring charge by period. Keep client-supplied parts explicit. Included travel updates wording at ₹9,000. Extra unpriced travel remains open. Three design concepts prompt a revision-round question. Print or copy and reopen the edited quote.
2. In Auto, enter 24 ordered, 20 received, two damaged. Route to delivery and confirm units and matches. Expect four short, two damaged within the 20 and 18 undamaged. Exercise excess, missing order, conflicting units, unknown condition, editable report and supplier message.
3. Enter a fractions objective and an anonymised observation. Verify each proposed gap cites the observation, two plausible explanations prompt a distinguishing question, and the edited activity and check survive reopen.
4. Open the fictional case. Compare “around eight” and “just after eight” with separate interview and claimed-event times. Ask which day/event is meant. Exercise open, confirmed and rejected links. Reopen and verify actor, decision, prior state, excerpts and history.
5. Try an ambiguous Auto request, an unsupported task and a classifier failure. Expect respectively one question, a general-review offer and a manual picker. Switch tasks, follow up and reopen without re-entering the account or references.
6. Reopen legacy projects, an approved baseline and change history, a stakeholder URL, a bathroom draft and a pre-upgrade shared review. Test stale revisions and retries, two languages plus code-mixed text, unavailable speech, labelled demo and offline startup.

Run `npm test` from each of `server/` and `client/`, then `npm run build` from `client/`. Use the live smoke with configured credentials separately. Verify each new workflow first through Express, then through the browser. Retain the proposed 24-fixture routing evaluation across explicit, ambiguous, unsupported and multilingual inputs. Target at least 90% correct routing or expected clarification on that set. Report the denominator, provider mode, latency, arithmetic discrepancies and user edits lost on reopen. Require all release scenarios to pass, with zero unsupported citations or invented charges on that set.

## What the owner supplies

1. Add the keys for the providers permitted to process review text to the backend configuration. Choose available model IDs if overriding defaults and restart. Run demo and per-provider live checks from the [setup guide](../README.md#hosted-inference).
2. For the compatibility run, use a disposable copy of a legacy project with multiple approved versions and a stakeholder link.
3. Review the quote wording, fictional interview script and anonymised lesson examples as acceptance fixtures. The implementation team can start with the scenarios above.
4. Run the migration rehearsal, browser walkthroughs and provider checks before moving the new version onto the existing database. Publish the rebrand once the acceptance results are recorded.


## Follow-up plan for reliability, usability and answer accuracy

| Priority | Work | Acceptance check |
|---|---|---|
| 1 | Make the bug backlog reproducible. Replay saved reviews, project and scope links, interrupted submissions, provider failures and microphone permission changes. Record the input, expected result and mode for each finding. | A regression check reproduces each confirmed defect before the fix and passes afterward. Run the full Express, React and browser checks on disposable data. |
| 2 | Build a reviewed set of representative answers across all workflows. Cover English, Hindi, Kannada and code-mixed speech and text. Include ambiguous input, disputed claims, absent references, uncommon currencies and units, quote precision and noisy audio. | Compare runs by workflow, language and provider. Track routing agreement, unsupported claims, missed critical fields, exact amount/date/count agreement and unnecessary follow-up questions. Use a separate set to check changes after tuning. |
| 3 | Use the evaluation results to improve answers. Show the source excerpt at the point of a finding, ask one question when a missing fact would change the answer, and require confirmation of ambiguous values before they enter calculations. Keep verified quantities and totals deterministic. | No wrong totals, invented excerpts or silent changes to approved scope in the acceptance set. A reviewer can trace each critical answer to a source or an explicit confirmation. |
| 4 | Watch first-time users on a phone and desktop. Test the generic start, specialist discovery and resuming saved work. Run physical-microphone and provider checks independently from demo walkthroughs. | Track first-click success, time to start, and completion without guidance. Verify typed recovery after mic denial, editable transcripts, and labelled samples. Use observed task usage before presenting any shortcuts as the most used. |
