import { Router } from 'express';
import { randomUUID } from 'crypto';
import { getDb } from '../db/schema.js';
import { validateBody, requireParam } from '../middleware/validate.js';

const router = Router();

// GET /api/projects — list all projects with latest scope status
router.get('/', (_req, res, next) => {
  try {
    const db = getDb();
    const projects = db.prepare(`
      SELECT p.*,
        (SELECT COUNT(*) FROM requirements r WHERE r.project_id = p.id) AS requirement_count,
        (SELECT COUNT(*) FROM change_requests cr WHERE cr.project_id = p.id) AS change_count,
        (SELECT status FROM scope_versions sv WHERE sv.project_id = p.id ORDER BY version DESC LIMIT 1) AS latest_scope_status,
        (SELECT version FROM scope_versions sv WHERE sv.project_id = p.id ORDER BY version DESC LIMIT 1) AS latest_scope_version
      FROM projects p
      ORDER BY p.updated_at DESC
    `).all();

    res.json({ projects });
  } catch (err) {
    next(err);
  }
});

// POST /api/projects — create new project
router.post('/', validateBody({
  name: { required: true, type: 'string' },
  language: { type: 'string' },
}), (req, res, next) => {
  try {
    const db = getDb();
    const id = randomUUID();
    const { name, description = '', language = 'en-IN' } = req.body;

    db.prepare(`
      INSERT INTO projects (id, name, description, language, status)
      VALUES (?, ?, ?, ?, 'draft')
    `).run(id, name.trim(), description, language);

    const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
    res.status(201).json({ project });
  } catch (err) {
    next(err);
  }
});

// GET /api/projects/:id — get full project details
router.get('/:id', requireParam('id'), (req, res, next) => {
  try {
    const db = getDb();
    const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(req.params.id);
    if (!project) {
      return res.status(404).json({ error: { message: 'Project not found', code: 'NOT_FOUND' } });
    }

    const conversations = db.prepare('SELECT * FROM conversations WHERE project_id = ? ORDER BY created_at ASC').all(project.id);
    const messages = db.prepare(`
      SELECT m.* FROM messages m
      JOIN conversations c ON m.conversation_id = c.id
      WHERE c.project_id = ?
      ORDER BY m.created_at ASC, m.rowid ASC
    `).all(project.id);

    const requirements = db.prepare('SELECT * FROM requirements WHERE project_id = ? ORDER BY created_at ASC').all(project.id);
    const scope_versions = db.prepare('SELECT * FROM scope_versions WHERE project_id = ? ORDER BY version DESC').all(project.id)
      .map((sv) => ({ ...sv, content: JSON.parse(sv.content) }));
    const change_requests = db.prepare('SELECT * FROM change_requests WHERE project_id = ? ORDER BY created_at DESC').all(project.id)
      .map((cr) => ({
        ...cr,
        analysis: JSON.parse(cr.analysis),
        change_document: cr.change_document ? JSON.parse(cr.change_document) : null,
      }));

    res.json({
      project,
      conversations,
      messages,
      requirements,
      scope_versions,
      change_requests,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/projects/:id/export — export full project bundle as JSON
router.get('/:id/export', requireParam('id'), (req, res, next) => {
  try {
    const db = getDb();
    const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(req.params.id);
    if (!project) {
      return res.status(404).json({ error: { message: 'Project not found', code: 'NOT_FOUND' } });
    }

    const conversations = db.prepare('SELECT * FROM conversations WHERE project_id = ? ORDER BY created_at ASC').all(project.id);
    const messages = db.prepare(`
      SELECT m.* FROM messages m
      JOIN conversations c ON m.conversation_id = c.id
      WHERE c.project_id = ?
      ORDER BY m.created_at ASC, m.rowid ASC
    `).all(project.id);
    const requirements = db.prepare('SELECT * FROM requirements WHERE project_id = ? ORDER BY created_at ASC').all(project.id);
    const scope_versions = db.prepare('SELECT * FROM scope_versions WHERE project_id = ? ORDER BY version DESC').all(project.id)
      .map((sv) => ({ ...sv, content: JSON.parse(sv.content) }));
    const change_requests = db.prepare('SELECT * FROM change_requests WHERE project_id = ? ORDER BY created_at DESC').all(project.id)
      .map((cr) => ({
        ...cr,
        analysis: JSON.parse(cr.analysis),
        change_document: cr.change_document ? JSON.parse(cr.change_document) : null,
      }));
    const investigations = db.prepare('SELECT * FROM investigations WHERE project_id = ? ORDER BY created_at DESC').all(project.id)
      .map((inv) => ({
        ...inv,
        report: JSON.parse(inv.report),
      }));
    const review_responses = db.prepare(`
      SELECT rr.id, rr.review_link_id, rr.reviewer_name, rr.decision, rr.comment, rr.created_at
      FROM review_responses rr
      JOIN review_links rl ON rr.review_link_id = rl.id
      WHERE rl.project_id = ?
      ORDER BY rr.created_at DESC
    `).all(project.id);

    const safeName = (project.name || 'project').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'project';
    res.setHeader('Content-Disposition', `attachment; filename="bolobrief-${safeName}.json"`);
    res.json({
      exported_at: new Date().toISOString(),
      project,
      conversations,
      messages,
      requirements,
      scope_versions,
      change_requests,
      investigations,
      review_responses,
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/projects/:id — update project
router.put('/:id', requireParam('id'), (req, res, next) => {
  try {
    const db = getDb();
    const existing = db.prepare('SELECT * FROM projects WHERE id = ?').get(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: { message: 'Project not found', code: 'NOT_FOUND' } });
    }

    const name = req.body.name !== undefined ? String(req.body.name).trim() : existing.name;
    const description = req.body.description !== undefined ? String(req.body.description) : existing.description;
    const language = req.body.language !== undefined ? String(req.body.language) : existing.language;
    const status = req.body.status !== undefined ? String(req.body.status) : existing.status;

    db.prepare(`
      UPDATE projects
      SET name = ?, description = ?, language = ?, status = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(name, description, language, status, req.params.id);

    const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(req.params.id);
    res.json({ project });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/projects/:id — delete project and cascade
router.delete('/:id', requireParam('id'), (req, res, next) => {
  try {
    const db = getDb();
    const existing = db.prepare('SELECT id FROM projects WHERE id = ?').get(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: { message: 'Project not found', code: 'NOT_FOUND' } });
    }

    db.prepare('DELETE FROM projects WHERE id = ?').run(req.params.id);
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/projects/:projectId/requirements/:reqId — update requirement provenance, status, priority, or description
router.patch('/:projectId/requirements/:reqId', requireParam('projectId', 'reqId'), (req, res, next) => {
  try {
    const db = getDb();
    const existing = db.prepare('SELECT * FROM requirements WHERE id = ? AND project_id = ?').get(req.params.reqId, req.params.projectId);
    if (!existing) {
      return res.status(404).json({ error: { message: 'Requirement not found', code: 'NOT_FOUND' } });
    }

    const allowedProvenance = new Set(['confirmed', 'inferred', 'assumed', 'client-approved']);
    if (req.body.provenance !== undefined && !allowedProvenance.has(req.body.provenance)) {
      return res.status(400).json({ error: { message: 'Invalid provenance value', code: 'VALIDATION_ERROR' } });
    }

    const provenance = req.body.provenance ?? existing.provenance ?? 'inferred';
    const status = req.body.status ?? existing.status;
    const priority = req.body.priority ?? existing.priority;
    const category = req.body.category !== undefined ? String(req.body.category).trim() || existing.category : existing.category;
    const description = req.body.description !== undefined ? String(req.body.description).trim() : existing.description;
    const confirmedAt = (provenance === 'confirmed' || provenance === 'client-approved')
      ? (existing.confirmed_at || new Date().toISOString())
      : existing.confirmed_at;

    db.prepare(`
      UPDATE requirements
      SET provenance = ?, status = ?, priority = ?, category = ?, description = ?, confirmed_at = ?
      WHERE id = ? AND project_id = ?
    `).run(provenance, status, priority, category, description, confirmedAt, req.params.reqId, req.params.projectId);

    const updated = db.prepare('SELECT * FROM requirements WHERE id = ?').get(req.params.reqId);
    res.json({ requirement: updated });
  } catch (err) {
    next(err);
  }
});

export default router;
