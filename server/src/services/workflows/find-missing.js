import { createHash, randomUUID } from 'node:crypto';
import { getDb } from '../../db/schema.js';
import { getWorkflow, workflowContracts } from './registry.js';
import { detectMismatch, routeReview } from './review-router.js';
import { fictionalCase } from './interview.js';
import { reviewInput, validateFindings } from './review-contract.js';

const pendingRequests = new Map();

function failure(status, code, message) {
  return Object.assign(new Error(message), { status, code });
}

export function readMissingReview(id) {
  const row = getDb().prepare('SELECT state, revision FROM missing_reviews WHERE id = ?').get(id);
  if (!row) throw failure(404, 'NOT_FOUND', 'Review not found.');
  return { schemaVersion: 1, references: [], sources: [], followUps: [], decisions: [], routeHistory: [],
    edits: {}, workflowStates: {}, sourceHistory: [], ...JSON.parse(row.state), reviewId: id, revision: row.revision };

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

function sourceDigest({ kind, text }) {
  return createHash('sha256').update(JSON.stringify([kind, text])).digest('hex');
}

function mergeInputs(workflowId, previous, updates) {
  if (workflowId === 'interview-accounts') return updates;
  if (workflowId !== 'project-quote') return updates || previous;
  if (!updates) return previous ? { ...previous, ready: false } : undefined;
  return { ...previous, ...updates, fields: { ...previous?.fields, ...updates.fields }, ready: updates.ready || false };
}

function readProjectBaseline(selection) {
  if (!selection) return null;
  const row = getDb().prepare(`
    SELECT projects.name, scope_versions.version, scope_versions.content
    FROM scope_versions JOIN projects ON projects.id = scope_versions.project_id
    WHERE projects.id = ? AND scope_versions.id = ? AND scope_versions.approved_at IS NOT NULL
  `).get(selection.projectId, selection.versionId);
  if (!row) throw failure(400, 'INVALID_BASELINE', 'Choose an approved scope version from the linked project.');
  return { project: { ...selection, name: row.name, version: row.version },
    source: { sourceId: 'project-baseline', kind: 'approved-scope', type: 'approved-scope', text: row.content } };
}

export async function findMissing(request) {
  const validated = reviewInput.safeParse(request);
  if (!validated.success) throw failure(400, 'VALIDATION_ERROR', validated.error.issues[0].message);
  const body = validated.data;
  const { requestId, selectedUseCaseId } = body;
  if (selectedUseCaseId && !['auto', 'general'].includes(selectedUseCaseId) && !getWorkflow(selectedUseCaseId)) {
    throw failure(400, 'UNKNOWN_WORKFLOW', 'Choose a workflow from the registry.');
  }

  if (!requestId) return applyReview(body);
  const fingerprint = createHash('sha256').update(JSON.stringify(body)).digest('hex');
  const pending = pendingRequests.get(requestId);
  if (pending) {
    if (pending.fingerprint !== fingerprint)
      throw failure(409, 'REQUEST_CONFLICT', 'This request ID was already used for different review changes.');
    return pending.result;
  }
  const result = applyReview(body, fingerprint);
  pendingRequests.set(requestId, { fingerprint, result });
  try {
    return await result;
  } finally {
    pendingRequests.delete(requestId);
  }
}

async function applyReview(body, fingerprint) {
  const { reviewId, requestId, selectedUseCaseId, draft, followUpTo } = body;
  const db = getDb();
  const replay = readReplay(db, requestId, fingerprint);
  if (replay) return replay;
  const previous = reviewId ? readMissingReview(reviewId) : null;
  const revision = body.revision ?? previous?.revision;
  if (previous && revision !== previous.revision) throw failure(409, 'REVISION_CONFLICT', 'Reopen the latest review before saving again.');

  const { edits, sourceCorrection } = body;
  const typed = { 'project-quote': body.quote, 'supplier-delivery': body.delivery, 'interview-accounts': body.interview };
  if (previous && (sourceCorrection || edits || Object.values(typed).some(Boolean)) && (!body.revision || !requestId)) {
    throw failure(400, 'VALIDATION_ERROR', 'Supply the review revision and a request ID for this change.');
  }
  let state;
  if (draft !== undefined || edits !== undefined) {
    const allowedEdits = previous?.workflowId === 'supplier-delivery' ? ['report', 'supplierMessage']
      : previous?.workflowId === 'lesson-learning-gap' ? ['activity', 'followUpQuestion'] : [];
    if (previous?.outcome !== 'review-ready' ||
        Object.keys(body).some((key) => !['reviewId', 'revision', 'requestId', 'draft', 'edits'].includes(key)) ||
        Object.keys(edits || {}).some((key) => !allowedEdits.includes(key))) {
      throw failure(400, 'VALIDATION_ERROR', 'Save only the editable output fields of the current review.');
    }
    state = { ...previous, ...(draft === undefined ? {} : { draft, draftEdited: true }),
      edits: { ...previous.edits, ...edits }, editsNeedReview: false };
  } else {
    if (sourceCorrection && !previous) throw failure(400, 'VALIDATION_ERROR', 'Open a review before correcting its source.');
    const input = sourceCorrection ?? previous?.input ?? body.input ?? '';
    const references = body.references ?? previous?.references ?? [];
    const language = body.language ?? previous?.language ?? 'en-IN';
    const explicit = selectedUseCaseId && selectedUseCaseId !== 'auto';
    const switchWorkflow = Boolean(selectedUseCaseId && previous?.workflowId && selectedUseCaseId !== previous.workflowId);
    const followUps = [...(previous?.followUps || [])];
    if (!input && !references.length && !followUps.length && !body.input &&
      !(body.interview && explicit && selectedUseCaseId === 'interview-accounts') &&
      !body.quote?.lines?.length && !body.delivery?.rows.length && !previous?.workflowId) {
      throw failure(400, 'VALIDATION_ERROR', 'Enter text or supply a reference.');
    }
    const route = explicit ? { workflowId: selectedUseCaseId,
      reason: selectedUseCaseId === previous?.workflowId ? previous.route?.reason : 'You selected this task.' }
      : !switchWorkflow && previous?.workflowId ? { workflowId: previous.workflowId, reason: previous.route?.reason }
        : await routeReview([input, ...followUps.map(({ text }) => text), previous && body.input].filter(Boolean).join('\n'), references, language);
    const { workflowId } = route;
    if (Object.entries(typed).some(([id, value]) => value && id !== workflowId)) {
      throw failure(400, 'VALIDATION_ERROR', 'These fields belong to a different workflow.');
    }
    const changed = previous?.workflowId !== workflowId;
    const workflow = getWorkflow(workflowId);
    const workflowStates = { ...previous?.workflowStates };
    if (changed && previous?.workflowId) {
      const { workflowId, typedInputs, output, edits, draft, draftEdited, findings, confirmed, editsNeedReview, generatedDraft, sourceSignature, execution } = previous;
      workflowStates[workflowId] = { typedInputs, output, edits, draft, draftEdited, findings, confirmed, editsNeedReview, generatedDraft, sourceSignature, execution };
    }
    const scoped = changed ? workflowStates[workflowId] : previous;
    const updates = typed[workflowId];
    const typedInputs = mergeInputs(workflowId, scoped?.typedInputs, updates);
    if (workflowId === 'interview-accounts' && updates?.decision && (!previous || !scoped?.output)) {
      throw failure(400, 'VALIDATION_ERROR', 'Open the fictional case before making a decision.');
    }
    if (workflowId === 'interview-accounts' && ((!previous && (body.input || references.length)) || (previous && body.input && !changed))) {
      throw failure(400, 'VALIDATION_ERROR', 'Interview comparison accepts only the built-in fictional case.');
    }
    const caseSnapshot = workflowId === 'interview-accounts' ? scoped?.output?.case || fictionalCase : null;
    const projectBaseline = workflowId === 'project-quote' ? readProjectBaseline(typedInputs?.project) : null;
    const deliverySources = workflowId === 'supplier-delivery' ? (typedInputs?.rows || []).map((row) => ({
      sourceId: `delivery:${row.id}`, kind: 'delivery-row', text: JSON.stringify(row),
    })) : [];
    const sourceHistory = [...(previous?.sourceHistory || [])];
    const sources = [
      ...(input ? [{ sourceId: 'input', kind: 'input', text: input,
        originalTranscript: previous ? previous.originalTranscript : body.originalTranscript,
        demo: previous ? Boolean(previous.sources.find(({ sourceId }) => sourceId === 'input')?.demo) : Boolean(body.demo) }] : []),
      ...references.map((reference) => ({ ...reference, sourceId: `reference:${reference.id}`, kind: reference.type })),
      ...deliverySources,
      ...(caseSnapshot?.accounts || []),
      ...(projectBaseline ? [projectBaseline.source] : []),
    ].map((source) => {
      const old = previous?.sources?.find(({ sourceId }) => sourceId === source.sourceId) ||
        sourceHistory.findLast(({ sourceId }) => sourceId === source.sourceId);
      const modified = old && sourceDigest(old) !== sourceDigest(source);
      if (modified && !sourceHistory.some(({ sourceId, sourceRevision }) =>
        sourceId === old.sourceId && sourceRevision === (old.sourceRevision || 1))) sourceHistory.push({ ...old, sourceRevision: old.sourceRevision || 1 });
      return { ...source, sourceRevision: (old?.sourceRevision || 1) + Number(Boolean(modified)) };
    });
    for (const old of previous?.sources || []) {
      if (['follow-up', 'interview', 'delivery-row'].includes(old.kind) || old.sourceId === 'project-baseline' || sources.some(({ sourceId }) => sourceId === old.sourceId)) continue;
      if (!sourceHistory.some(({ sourceId, sourceRevision }) => sourceId === old.sourceId && sourceRevision === (old.sourceRevision || 1)))
        sourceHistory.push({ ...old, sourceRevision: old.sourceRevision || 1 });
    }
    const relevant = sources.filter(({ kind }) => caseSnapshot ? kind === 'interview' :
      kind === 'input' || kind === 'delivery-row' || workflow?.references.includes(kind));
    const sourceSignature = createHash('sha256').update(JSON.stringify(relevant.map(({ sourceId, text, kind }) => [sourceId, text, kind]))).digest('hex');
    const sourceChanged = Boolean(scoped && (scoped.sourceSignature ? scoped.sourceSignature !== sourceSignature : (body.references || sourceCorrection)));
    const decisionTime = new Date().toISOString();
    const priorDecisions = previous?.schemaVersion === 1 ? Object.entries(previous.answers || {}).map(([findingId, answer]) => ({
      findingId, answer, workflowId: previous.workflowId, state: 'answered', actor: null, at: null, targeted: false,
      sources: previous.sources.filter(({ kind }) => kind !== 'follow-up').map((source) =>
        ({ id: source.sourceId, revision: source.sourceRevision || 1, digest: sourceDigest(source) })),
    })) : previous?.decisions || [];
    const decisions = priorDecisions.map((decision) => {
      if (decision.state !== 'answered') return decision;
      const scope = getWorkflow(decision.workflowId);
      const ids = new Map(sources.map((entry) => [entry.sourceId, entry]));
      const staleEvidence = decision.sources.some(({ id, digest }) => {
        const source = ids.get(id);
        if (!source && decision.workflowId !== workflowId && (id === 'project-baseline' || id.startsWith('delivery:'))) return false;
        return !source || sourceDigest(source) !== digest;
      });
      const newRelevant = !decision.targeted && sources.some((source) =>
        (source.kind === 'input' || scope?.references.includes(source.kind)) && !decision.sources.some(({ id }) => id === source.sourceId));
      return staleEvidence || newRelevant ? { ...decision, state: 'needs-reconfirmation', reopenedAt: decisionTime } : decision;
    });
    if (previous && body.input) {
      if (followUps.length >= 30) throw failure(400, 'VALIDATION_ERROR', 'This review has reached its follow-up limit.');
      if (followUpTo) {
        const target = previous.findings?.find(({ id }) => id === followUpTo);
        if (!target || changed) throw failure(400, 'VALIDATION_ERROR', 'Select an open finding in the current review.');
        const targeted = target.evidence.length > 0;
        const checked = targeted ? relevant.filter(({ sourceId }) => target.evidence.some((entry) => entry.sourceId === sourceId)) : relevant;
        for (let index = 0; index < decisions.length; index += 1) {
          const prior = decisions[index];
          if (prior.workflowId === workflowId && prior.findingId === followUpTo && prior.state !== 'superseded')
            decisions[index] = { ...prior, state: 'superseded', supersededAt: decisionTime };
        }
        decisions.push({ findingId: followUpTo, workflowId, answer: body.input, state: 'answered', actor: 'Reviewer',
          at: decisionTime, targeted, sources: checked.map((source) => ({ id: source.sourceId, revision: source.sourceRevision, digest: sourceDigest(source) })) });
      }
      followUps.push({ sourceId: `answer:${followUps.length + 1}`, kind: 'follow-up', text: body.input,
        workflowId, sourceRevision: 1, ...(followUpTo ? { findingId: followUpTo } : {}),
        ...(body.originalTranscript ? { originalTranscript: body.originalTranscript } : {}), demo: Boolean(body.demo) });
    } else if (followUpTo) {
      throw failure(400, 'VALIDATION_ERROR', 'Enter a confirmed answer for the finding.');
    }
    const answers = {};
    for (const decision of decisions) {
      if (decision.workflowId === workflowId && decision.state === 'answered') answers[decision.findingId] = decision.answer;
    }
    const currentFollowUps = followUps.filter((entry) => !caseSnapshot &&
      (!entry.workflowId || entry.workflowId === workflowId) &&
      (!entry.findingId || Object.hasOwn(answers, entry.findingId)));
    const selection = explicit ? 'explicit' : !changed ? previous?.selection : 'auto';
    const confirmed = body.confirmed ?? (!sourceChanged && !updates && Boolean(scoped?.confirmed));
    state = {
      schemaVersion: 2, input, references, language, sources: [...sources, ...followUps], followUps, answers, confirmed,
      originalInput: previous?.originalInput ?? previous?.input ?? input, decisions, workflowStates, sourceSignature, sourceHistory,
      ...(!caseSnapshot && typedInputs ? { typedInputs } : {}),
      edits: scoped?.edits || {}, editsNeedReview: Boolean(scoped?.editsNeedReview || (sourceChanged &&
        (scoped?.draftEdited || Object.keys(scoped?.edits || {}).length))),
      originalTranscript: previous?.originalTranscript ?? (!previous ? body.originalTranscript : undefined),
      transcriptDemo: Boolean(previous?.transcriptDemo || body.demo),
      demo: Boolean(previous?.transcriptDemo || body.demo),
      route: { workflowId, reason: route.reason || route.question || 'Continue the current task.', selection, execution: route.execution || (!changed ? previous?.route?.execution : undefined) },
      routeHistory: [...(previous?.routeHistory || []), ...(!previous || changed || switchWorkflow || (explicit && previous.selection !== selection)
        ? [{ ...route, selection, at: decisionTime }] : [])],
      ...(workflowId ? { workflowId, selection } : route),
    };

    if (workflow) {
      const context = { workflowId, input: input || currentFollowUps[0]?.text || '', language,
        references: relevant.filter(({ sourceId }) => sourceId.startsWith('reference:') || sourceId === 'project-baseline'),
        sources: [...relevant, ...currentFollowUps], followUps: currentFollowUps, answers, confirmed,
        previous: scoped ? { findings: scoped.findings, execution: scoped.execution } : null, activeQuestion: followUpTo,
        typedInputs, projectBaseline, caseSnapshot, previousOutput: scoped?.output, sourceChanged };
      if (caseSnapshot) context.input = '';
      const result = !context.input && ['client-brief', 'renovation-quote', 'renovation-scope'].includes(workflowId)
        ? { needed: [workflow.required] }
        : await workflow.review(context);
      const mismatch = !caseSnapshot && detectMismatch(workflowId, input, references);
      if (mismatch) state.mismatch = mismatch;
      if (result.needed) Object.assign(state, result, { outcome: 'more-input-needed',
        draft: scoped?.draft, draftEdited: scoped?.draftEdited, generatedDraft: scoped?.generatedDraft });
      else {
        const findings = validateFindings(result.findings, context.sources);
        const draftEdited = Boolean(scoped?.draftEdited);
        if (result.output) result.output = workflow.schema.parse(result.output);
        Object.assign(state, result, {
          outcome: 'review-ready', findings, draftEdited, generatedDraft: result.draft ?? null,
          draft: draftEdited ? scoped.draft : result.draft ?? null,
          nextActions: [...new Set([
            ...findings.map(({ nextAction }) => nextAction),
            ...(result.details?.followUpQuestion ? [result.details.followUpQuestion] : []),
          ])],
          analysisDemo: Boolean(result.demo), demo: Boolean(state.demo || result.demo),
          execution: { schemaVersion: 1, ...(result.execution || { mode: result.demo ? 'sample' : 'deterministic' }) },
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
