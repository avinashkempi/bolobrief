import { createHash, randomUUID } from 'node:crypto';
import { getDb } from '../../db/schema.js';
import { getWorkflow, workflowContracts } from './registry.js';
import { detectMismatch, routeReview } from './review-router.js';
import { reviewGeneral } from './general-review.js';
import { reviewInput, validateFindings } from './review-contract.js';

function failure(status, code, message) {
  return Object.assign(new Error(message), { status, code });
}

export function readMissingReview(id) {
  const row = getDb().prepare('SELECT state, revision FROM missing_reviews WHERE id = ?').get(id);
  if (!row) throw failure(404, 'NOT_FOUND', 'Review not found.');
  return { ...JSON.parse(row.state), reviewId: id, revision: row.revision };
}

export function listMissingReviews() {
  return getDb().prepare(`
    SELECT id AS reviewId, revision, updated_at,
      json_extract(state, '$.input') AS input,
      json_extract(state, '$.workflowId') AS workflowId,
      json_extract(state, '$.demo') AS demo,
      json_extract(state, '$.outcome') AS outcome
    FROM missing_reviews ORDER BY updated_at DESC, rowid DESC
  `).all();
}

function readReplay(db, requestId, fingerprint) {
  if (!requestId) return null;
  const operation = db.prepare('SELECT review_id, fingerprint FROM missing_review_requests WHERE id = ?').get(requestId);
  if (!operation) return null;
  if (operation.fingerprint !== fingerprint) throw failure(409, 'REQUEST_CONFLICT', 'This request ID was already used for different review changes.');
  return readMissingReview(operation.review_id);
}

export async function findMissing(request) {
  const validated = reviewInput.safeParse(request);
  if (!validated.success) throw failure(400, 'VALIDATION_ERROR', validated.error.issues[0].message);
  const body = validated.data;
  const { reviewId, requestId, selectedUseCaseId, draft, followUpTo } = body;
  if (selectedUseCaseId && !['auto', 'general'].includes(selectedUseCaseId) && !getWorkflow(selectedUseCaseId)) {
    throw failure(400, 'UNKNOWN_WORKFLOW', 'Choose a workflow from the registry.');
  }

  const db = getDb();
  const fingerprint = requestId && createHash('sha256').update(JSON.stringify(body)).digest('hex');
  const replay = readReplay(db, requestId, fingerprint);
  if (replay) return replay;
  const previous = reviewId ? readMissingReview(reviewId) : null;
  const revision = body.revision ?? previous?.revision;
  if (previous && revision !== previous.revision) throw failure(409, 'REVISION_CONFLICT', 'Reopen the latest review before saving again.');

  let state;
  if (draft !== undefined) {
    if (previous?.outcome !== 'review-ready' || Object.keys(body).some((key) => !['reviewId', 'revision', 'requestId', 'draft'].includes(key))) {
      throw failure(400, 'VALIDATION_ERROR', 'Save draft edits separately on an existing review.');
    }
    state = { ...previous, draft, draftEdited: true };
  } else {
    const input = previous ? previous.input : body.input || '';
    const references = body.references ?? previous?.references ?? [];
    if (!input && !references.length && !previous?.followUps.length && !body.input) throw failure(400, 'VALIDATION_ERROR', 'Enter text or supply a reference.');
    const language = body.language ?? previous?.language ?? 'en-IN';
    const explicit = selectedUseCaseId && selectedUseCaseId !== 'auto';
    const switchWorkflow = Boolean(selectedUseCaseId && previous?.workflowId && selectedUseCaseId !== previous.workflowId);
    const followUps = [...(previous?.followUps || [])];
    const answers = switchWorkflow ? {} : { ...previous?.answers };
    if (previous && body.input) {
      if (followUps.length >= 30) throw failure(400, 'VALIDATION_ERROR', 'This review has reached its follow-up limit.');
      if (followUpTo) {
        if (switchWorkflow || !previous.findings?.some(({ id }) => id === followUpTo)) {
          throw failure(400, 'VALIDATION_ERROR', 'Select an open finding in the current review.');
        }
        answers[followUpTo] = body.input;
      }
      followUps.push({ sourceId: `answer:${followUps.length + 1}`, kind: 'follow-up', text: body.input,
        ...(followUpTo ? { findingId: followUpTo } : {}),
        ...(body.originalTranscript ? { originalTranscript: body.originalTranscript } : {}), demo: Boolean(body.demo) });
    } else if (followUpTo) {
      throw failure(400, 'VALIDATION_ERROR', 'Enter a confirmed answer for the finding.');
    }
    const sources = [
      ...(input ? [{ sourceId: 'input', kind: 'input', text: input }] : []),
      ...references.map((reference) => ({ ...reference, sourceId: `reference:${reference.id}`, kind: reference.type })),
      ...followUps,
    ];
    const sourcedReferences = sources.filter(({ sourceId }) => sourceId.startsWith('reference:'));
    const route = explicit ? { workflowId: selectedUseCaseId }
      : !switchWorkflow && previous?.workflowId ? { workflowId: previous.workflowId }
        : await routeReview([input, ...followUps.map(({ text }) => text)].join('\n'), references, language);
    const { workflowId } = route;
    const changed = previous?.workflowId !== workflowId;
    const confirmed = body.confirmed ?? (!body.references && !changed && Boolean(previous?.confirmed));
    state = {
      input, references, language, sources, followUps, answers, confirmed,
      originalTranscript: previous?.originalTranscript ?? (!previous ? body.originalTranscript : undefined),
      transcriptDemo: Boolean(previous?.transcriptDemo || body.demo),
      demo: Boolean(previous?.transcriptDemo || body.demo),
      ...(workflowId ? { workflowId, selection: explicit ? 'explicit' : !changed ? previous?.selection : 'auto' } : route),
    };

    if (workflowId) {
      const workflow = getWorkflow(workflowId);
      const context = { input: input || followUps[0]?.text || '', language, references: sourcedReferences, sources, followUps, answers, confirmed, previous: changed ? null : previous };
      const result = workflow && !context.input && ['client-brief', 'renovation-quote', 'renovation-scope'].includes(workflowId)
        ? { needed: [workflow.required] }
        : await (workflow?.review || reviewGeneral)(context);
      const mismatch = workflow && detectMismatch(workflowId, input, references);
      if (mismatch) state.mismatch = mismatch;
      if (result.needed) Object.assign(state, result, { outcome: 'more-input-needed' });
      else {
        const findings = validateFindings(result.findings, sources);
        const draftEdited = !changed && Boolean(previous?.draftEdited);
        Object.assign(state, result, {
          outcome: 'review-ready', findings, draftEdited,
          draft: draftEdited ? previous.draft : result.draft ?? null,
          nextActions: [...new Set([
            ...findings.map(({ nextAction }) => nextAction),
            ...(result.details?.followUpQuestion ? [result.details.followUpQuestion] : []),
          ])],
          analysisDemo: Boolean(result.demo), demo: Boolean(state.demo || result.demo),
        });
      }
    }
  }

  const id = reviewId || randomUUID();
  delete state.reviewId;
  delete state.revision;
  db.exec('BEGIN IMMEDIATE');
  try {
    const existing = readReplay(db, requestId, fingerprint);
    if (existing) {
      db.exec('COMMIT');
      return existing;
    }
    const saved = previous
      ? db.prepare(`UPDATE missing_reviews SET state = ?, revision = revision + 1, updated_at = datetime('now')
          WHERE id = ? AND revision = ? RETURNING revision`).get(JSON.stringify(state), id, revision)
      : db.prepare('INSERT INTO missing_reviews (id, state) VALUES (?, ?) RETURNING revision').get(id, JSON.stringify(state));
    if (!saved) throw failure(409, 'REVISION_CONFLICT', 'Reopen the latest review before saving again.');
    if (requestId) db.prepare('INSERT INTO missing_review_requests (id, review_id, fingerprint) VALUES (?, ?, ?)').run(requestId, id, fingerprint);
    db.exec('COMMIT');
    return { ...state, reviewId: id, revision: saved.revision };
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export { workflowContracts };
