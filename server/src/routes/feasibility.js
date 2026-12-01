import { Router } from 'express';
import { randomUUID } from 'crypto';
import { getDb } from '../db/schema.js';
import { requireParam } from '../middleware/validate.js';
import { investigateFeasibility } from '../services/feasibility/investigator.js';

const router = Router({ mergeParams: true });

// GET /api/projects/:projectId/feasibility
router.get('/', requireParam('projectId'), (req, res, next) => {
  try {
    const db = getDb();
    const project = db.prepare('SELECT id FROM projects WHERE id = ?').get(req.params.projectId);
    if (!project) {
      return res.status(404).json({ error: { message: 'Project not found', code: 'NOT_FOUND' } });
    }

    const investigations = db.prepare(`
      SELECT * FROM investigations WHERE project_id = ? ORDER BY created_at DESC
    `).all(project.id).map((row) => ({
      ...row,
      report: JSON.parse(row.report),
    }));

    res.json({ investigations });
  } catch (err) {
    next(err);
  }
});

// POST /api/projects/:projectId/feasibility/investigate
router.post('/investigate', requireParam('projectId'), async (req, res, next) => {
  try {
    const db = getDb();
    const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(req.params.projectId);
    if (!project) {
      return res.status(404).json({ error: { message: 'Project not found', code: 'NOT_FOUND' } });
    }

    const question = (req.body.question || '').trim();
    const repositoryRef = (req.body.repository_ref || '').trim() || null;

    if (!question) {
      return res.status(400).json({ error: { message: 'question is required', code: 'VALIDATION_ERROR' } });
    }

    const scopeRow = db.prepare(`
      SELECT * FROM scope_versions WHERE project_id = ? AND status = 'approved' ORDER BY version DESC LIMIT 1
    `).get(project.id);
    const scope = scopeRow ? { ...scopeRow, content: JSON.parse(scopeRow.content) } : null;

    let result;
    try {
      result = await investigateFeasibility({ question, repositoryRef, project, scope });
    } catch (err) {
      return res.status(400).json({ error: { message: err.message, code: 'FEASIBILITY_ERROR' } });
    }

    const id = randomUUID();
    db.prepare(`
      INSERT INTO investigations (id, project_id, question, repository_ref, report, status)
      VALUES (?, ?, ?, ?, ?, 'completed')
    `).run(id, project.id, question, repositoryRef, JSON.stringify(result.report));

    const saved = db.prepare('SELECT * FROM investigations WHERE id = ?').get(id);
    res.status(201).json({
      investigation: { ...saved, report: JSON.parse(saved.report) },
      demo: result.demo,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
