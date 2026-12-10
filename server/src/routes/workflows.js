import { Router } from 'express';
import { randomUUID } from 'crypto';
import { z } from 'zod';
import { getDb } from '../db/schema.js';
import { getWorkflow, listWorkflows } from '../services/workflows/registry.js';

const router = Router();
const text = (max) => z.string().trim().max(max);
const newReview = z.object({
  title: text(160).min(1),
  notes: text(16000).min(1),
  quote: text(16000).default(''),
  originalTranscript: text(16000).optional(),
  language: text(40).default('en-IN'),
  demo: z.boolean().default(false),
});
const changes = z.object({
  revision: z.number().int().min(1),
  answers: z.record(z.string(), text(1200)).optional(),
  draft: z.string().max(32000).optional(),
}).refine(({ answers, draft }) => (answers === undefined) !== (draft === undefined));

function readReview(row) {
  const { input, findings, answers, ...columns } = row;
  return { ...columns, ...JSON.parse(input), findings: JSON.parse(findings), answers: JSON.parse(answers) };
}

function error(res, status, code, message) {
  return res.status(status).json({ error: { code, message } });
}

router.get('/', (_req, res) => res.json({ workflows: listWorkflows() }));

router.use('/:workflowId', (req, res, next) => {
  const workflow = getWorkflow(req.params.workflowId);
  if (!workflow?.analyze) return error(res, 404, 'NOT_FOUND', 'Review workflow not found.');
  res.locals.workflow = workflow;
  next();
});

router.get('/:workflowId/reviews', (req, res) => {
  const reviews = getDb().prepare(`
    SELECT id, title, updated_at, json_extract(input, '$.demo') AS demo
    FROM workflow_reviews WHERE workflow_id = ? ORDER BY updated_at DESC, rowid DESC
  `).all(req.params.workflowId);
  res.json({ reviews });
});

router.get('/:workflowId/sample', (_req, res) => res.json({ notes: res.locals.workflow.sample }));

router.post('/:workflowId/reviews', (req, res) => {
  const validated = newReview.safeParse(req.body);
  if (!validated.success) return error(res, 400, 'VALIDATION_ERROR', 'Enter a review title and site notes within the field limits.');
  const { title, ...input } = validated.data;
  const { workflowId } = req.params;
  const { analyze, buildDraft } = res.locals.workflow;
  const findings = analyze(input);
  const id = randomUUID();
  const row = getDb().prepare(`
    INSERT INTO workflow_reviews (id, workflow_id, title, input, findings, draft)
    VALUES (?, ?, ?, ?, ?, ?) RETURNING *
  `).get(id, workflowId, title, JSON.stringify(input), JSON.stringify(findings), buildDraft(findings, {}));
  res.status(201).json({ review: readReview(row) });
});

router.get('/:workflowId/reviews/:id', (req, res) => {
  const row = getDb().prepare('SELECT * FROM workflow_reviews WHERE workflow_id = ? AND id = ?')
    .get(req.params.workflowId, req.params.id);
  if (!row) return error(res, 404, 'NOT_FOUND', 'Review not found.');
  res.json({ review: readReview(row) });
});

router.patch('/:workflowId/reviews/:id', (req, res) => {
  const validated = changes.safeParse(req.body);
  if (!validated.success) return error(res, 400, 'VALIDATION_ERROR', 'Provide a revision and either confirmed details or an edited draft within the field limits.');
  const { revision, answers, draft } = validated.data;
  const db = getDb();
  const { workflowId, id } = req.params;
  const row = db.prepare('SELECT * FROM workflow_reviews WHERE workflow_id = ? AND id = ?').get(workflowId, id);
  if (!row) return error(res, 404, 'NOT_FOUND', 'Review not found.');
  const review = readReview(row);
  const allowed = new Set(review.findings.map((finding) => finding.id));
  if (answers && Object.keys(answers).some((key) => !allowed.has(key))) {
    return error(res, 400, 'VALIDATION_ERROR', 'A confirmation must reference a checklist item.');
  }
  const saved = db.prepare(`
    UPDATE workflow_reviews
    SET answers = ?, draft = ?, revision = revision + 1, updated_at = datetime('now')
    WHERE workflow_id = ? AND id = ? AND revision = ? RETURNING *
  `).get(
    JSON.stringify(answers ?? review.answers),
    draft ?? res.locals.workflow.buildDraft(review.findings, answers),
    workflowId, id, revision,
  );
  if (!saved) return error(res, 409, 'REVISION_CONFLICT', 'This review changed in another tab. Reopen it before saving again.');
  res.json({ review: readReview(saved) });
});

export default router;
