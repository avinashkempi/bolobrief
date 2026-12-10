import { Router } from 'express';
import { randomBytes, randomUUID } from 'crypto';
import { getDb } from '../db/schema.js';
import { requireParam } from '../middleware/validate.js';

export const projectReviewRouter = Router({ mergeParams: true });
export const publicReviewRouter = Router();

function validateLinkState(link) {
  if (!link) {
    return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Review link not found' };
  }
  if (link.revoked_at) {
    return { ok: false, status: 410, code: 'LINK_REVOKED', message: 'This review link has been revoked by the project owner.' };
  }
  if (new Date(link.expires_at).getTime() <= Date.now()) {
    return { ok: false, status: 410, code: 'LINK_EXPIRED', message: 'This review link has expired.' };
  }
  return { ok: true };
}

// GET /api/projects/:projectId/review-links
projectReviewRouter.get('/', requireParam('projectId'), (req, res, next) => {
  try {
    const db = getDb();
    const links = db.prepare(`
      SELECT rl.*, sv.version AS scope_version
      FROM review_links rl
      JOIN scope_versions sv ON rl.scope_version_id = sv.id
      WHERE rl.project_id = ?
      ORDER BY rl.created_at DESC
    `).all(req.params.projectId);

    const responses = db.prepare(`
      SELECT rr.*, rl.scope_version_id
      FROM review_responses rr
      JOIN review_links rl ON rr.review_link_id = rl.id
      WHERE rl.project_id = ?
      ORDER BY rr.created_at DESC
    `).all(req.params.projectId);

    res.json({
      links: links.map((l) => ({ ...l, allow_decision: Boolean(l.allow_decision) })),
      responses,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/projects/:projectId/review-links
projectReviewRouter.post('/', requireParam('projectId'), (req, res, next) => {
  try {
    const db = getDb();
    const project = db.prepare('SELECT id FROM projects WHERE id = ?').get(req.params.projectId);
    if (!project) {
      return res.status(404).json({ error: { message: 'Project not found', code: 'NOT_FOUND' } });
    }

    const scopeVersionId = req.body.scope_version_id;
    const scope = scopeVersionId
      ? db.prepare('SELECT * FROM scope_versions WHERE id = ? AND project_id = ?').get(scopeVersionId, project.id)
      : db.prepare('SELECT * FROM scope_versions WHERE project_id = ? ORDER BY version DESC LIMIT 1').get(project.id);

    if (!scope) {
      return res.status(404).json({ error: { message: 'No scope version found to share', code: 'NOT_FOUND' } });
    }

    const hours = Math.max(1, Math.min(720, Number(req.body.expires_in_hours) || 72));
    const expiresAt = new Date(Date.now() + hours * 3600 * 1000).toISOString();
    const allowDecision = req.body.allow_decision === false ? 0 : 1;
    const token = randomBytes(24).toString('hex');
    const id = randomUUID();

    db.prepare(`
      INSERT INTO review_links (id, project_id, scope_version_id, token, allow_decision, expires_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, project.id, scope.id, token, allowDecision, expiresAt);

    const created = db.prepare('SELECT * FROM review_links WHERE id = ?').get(id);
    res.status(201).json({
      link: { ...created, allow_decision: Boolean(created.allow_decision), scope_version: scope.version },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/projects/:projectId/review-links/:linkId/revoke
projectReviewRouter.post('/:linkId/revoke', requireParam('projectId', 'linkId'), (req, res, next) => {
  try {
    const db = getDb();
    const link = db.prepare('SELECT * FROM review_links WHERE id = ? AND project_id = ?').get(req.params.linkId, req.params.projectId);
    if (!link) {
      return res.status(404).json({ error: { message: 'Review link not found', code: 'NOT_FOUND' } });
    }
    db.prepare(`UPDATE review_links SET revoked_at = datetime('now') WHERE id = ?`).run(link.id);
    const updated = db.prepare('SELECT * FROM review_links WHERE id = ?').get(link.id);
    res.json({ link: { ...updated, allow_decision: Boolean(updated.allow_decision) } });
  } catch (err) {
    next(err);
  }
});

// GET /api/review/:token — public read-only scope review
publicReviewRouter.get('/:token', requireParam('token'), (req, res, next) => {
  try {
    const db = getDb();
    const link = db.prepare('SELECT * FROM review_links WHERE token = ?').get(req.params.token);
    const check = validateLinkState(link);
    if (!check.ok) {
      return res.status(check.status).json({ error: { message: check.message, code: check.code } });
    }

    const project = db.prepare('SELECT id, name, language, status FROM projects WHERE id = ?').get(link.project_id);
    const scope = db.prepare('SELECT id, version, content, status, approved_at, created_at, demo FROM scope_versions WHERE id = ?').get(link.scope_version_id);
    const responses = db.prepare('SELECT id, reviewer_name, decision, comment, created_at FROM review_responses WHERE review_link_id = ? ORDER BY created_at DESC').all(link.id);

    res.json({
      project,
      scope: { ...scope, content: JSON.parse(scope.content) },
      allow_decision: Boolean(link.allow_decision),
      expires_at: link.expires_at,
      responses,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/review/:token/respond — submit attributed reviewer comment/approval/change request
publicReviewRouter.post('/:token/respond', requireParam('token'), (req, res, next) => {
  try {
    const db = getDb();
    const link = db.prepare('SELECT * FROM review_links WHERE token = ?').get(req.params.token);
    const check = validateLinkState(link);
    if (!check.ok) {
      return res.status(check.status).json({ error: { message: check.message, code: check.code } });
    }

    const reviewerName = (req.body.reviewer_name || '').trim();
    const decision = req.body.decision || 'comment';
    const comment = (req.body.comment || '').trim();

    if (!reviewerName) {
      return res.status(400).json({ error: { message: 'reviewer_name is required', code: 'VALIDATION_ERROR' } });
    }
    if (!['approved', 'changes_requested', 'comment'].includes(decision)) {
      return res.status(400).json({ error: { message: 'Invalid decision value', code: 'VALIDATION_ERROR' } });
    }
    if (decision !== 'comment' && !link.allow_decision) {
      return res.status(403).json({ error: { message: 'Decisions are disabled for this read-only review link.', code: 'DECISION_DISABLED' } });
    }

    const id = randomUUID();
    db.prepare(`
      INSERT INTO review_responses (id, review_link_id, reviewer_name, decision, comment)
      VALUES (?, ?, ?, ?, ?)
    `).run(id, link.id, reviewerName, decision, comment || null);

    const saved = db.prepare('SELECT * FROM review_responses WHERE id = ?').get(id);
    res.status(201).json({ response: saved });
  } catch (err) {
    next(err);
  }
});
