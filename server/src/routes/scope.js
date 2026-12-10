import { Router } from 'express';
import { randomUUID } from 'crypto';
import { getDb } from '../db/schema.js';
import { requireParam } from '../middleware/validate.js';
import { buildScopePrompt } from '../prompts/scope.js';
import { ScopeSchema } from '../schemas/aiSchemas.js';
import { shouldUseDemoForLLM, callLLMWithRetry, demo, simulateAiDelay } from '../services/ai-orchestrator.js';

const router = Router({ mergeParams: true });

// GET /api/projects/:projectId/scope — get latest scope version
router.get('/', requireParam('projectId'), (req, res, next) => {
  try {
    const db = getDb();
    const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(req.params.projectId);
    if (!project) {
      return res.status(404).json({ error: { message: 'Project not found', code: 'NOT_FOUND' } });
    }

    const latest = db.prepare(`
      SELECT * FROM scope_versions WHERE project_id = ? ORDER BY version DESC LIMIT 1
    `).get(project.id);

    if (!latest) {
      return res.json({ scope: null });
    }

    res.json({
      scope: {
        ...latest,
        content: JSON.parse(latest.content),
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/projects/:projectId/scope/versions — get all scope versions
router.get('/versions', requireParam('projectId'), (req, res, next) => {
  try {
    const db = getDb();
    const versions = db.prepare(`
      SELECT * FROM scope_versions WHERE project_id = ? ORDER BY version DESC
    `).all(req.params.projectId).map((sv) => ({
      ...sv,
      content: JSON.parse(sv.content),
    }));

    res.json({ versions });
  } catch (err) {
    next(err);
  }
});

async function generateScopeForProject(req, res, next) {
  try {
    const db = getDb();
    const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(req.params.projectId);
    if (!project) {
      return res.status(404).json({ error: { message: 'Project not found', code: 'NOT_FOUND' } });
    }

    const requirements = db.prepare('SELECT * FROM requirements WHERE project_id = ? ORDER BY created_at ASC').all(project.id);
    const messages = db.prepare(`
      SELECT m.* FROM messages m
      JOIN conversations c ON m.conversation_id = c.id
      WHERE c.project_id = ?
      ORDER BY m.created_at ASC
    `).all(project.id);

    const useDemo = await shouldUseDemoForLLM();
    let scopeContent;
    let isDemo = useDemo;

    if (useDemo) {
      await simulateAiDelay(3500);
      scopeContent = demo.getDemoScope(requirements);
    } else {
      const prompt = buildScopePrompt(project, requirements, messages);
      const aiRes = await callLLMWithRetry(prompt, { zodSchema: ScopeSchema });
      if (!aiRes.success || !aiRes.parsed) {
        return res.status(502).json({
          error: {
            message: aiRes.error || 'LLM scope generation failed',
            code: 'LLM_ERROR',
          },
        });
      }
      scopeContent = aiRes.parsed;
    }

    const latestExisting = db.prepare('SELECT id, version FROM scope_versions WHERE project_id = ? ORDER BY version DESC LIMIT 1').get(project.id);
    const nextVersion = (latestExisting?.version || 0) + 1;
    const id = randomUUID();

    db.prepare(`
      INSERT INTO scope_versions (id, project_id, version, content, status, parent_version_id, demo)
      VALUES (?, ?, ?, ?, 'draft', ?, ?)
    `).run(id, project.id, nextVersion, JSON.stringify(scopeContent), latestExisting?.id || null, Number(isDemo || messages.some((m) => m.demo)));

    if (project.status === 'draft' || project.status === 'clarifying') {
      db.prepare('UPDATE projects SET status = ?, updated_at = datetime(\'now\') WHERE id = ?')
        .run('scoped', project.id);
    }

    const created = db.prepare('SELECT * FROM scope_versions WHERE id = ?').get(id);
    res.status(201).json({
      scope: { ...created, content: JSON.parse(created.content) },
      demo: isDemo,
    });
  } catch (err) {
    next(err);
  }
}

// POST /api/projects/:projectId/scope/generate
router.post('/generate', requireParam('projectId'), generateScopeForProject);
// POST /api/projects/:projectId/scope/regenerate
router.post('/regenerate', requireParam('projectId'), generateScopeForProject);

// PUT /api/projects/:projectId/scope — update latest draft scope
router.put('/', requireParam('projectId'), (req, res, next) => {
  try {
    const db = getDb();
    const latest = db.prepare('SELECT * FROM scope_versions WHERE project_id = ? ORDER BY version DESC LIMIT 1').get(req.params.projectId);
    if (!latest) {
      return res.status(404).json({ error: { message: 'No scope version found', code: 'NOT_FOUND' } });
    }
    if (latest.status !== 'draft') {
      return res.status(400).json({ error: { message: 'Approved or superseded scope versions are immutable. Generate a new version or submit a change request.', code: 'IMMUTABLE_SCOPE' } });
    }

    const newContent = req.body.content || req.body;
    db.prepare('UPDATE scope_versions SET content = ? WHERE id = ?').run(JSON.stringify(newContent), latest.id);
    db.prepare('UPDATE projects SET updated_at = datetime(\'now\') WHERE id = ?').run(req.params.projectId);

    const updated = db.prepare('SELECT * FROM scope_versions WHERE id = ?').get(latest.id);
    res.json({ scope: { ...updated, content: JSON.parse(updated.content) } });
  } catch (err) {
    next(err);
  }
});

// PUT /api/projects/:projectId/scope/:versionId — update specific draft scope version
router.put('/:versionId', requireParam('projectId', 'versionId'), (req, res, next) => {
  try {
    const db = getDb();
    const sv = db.prepare('SELECT * FROM scope_versions WHERE id = ? AND project_id = ?').get(req.params.versionId, req.params.projectId);
    if (!sv) {
      return res.status(404).json({ error: { message: 'Scope version not found', code: 'NOT_FOUND' } });
    }
    if (sv.status !== 'draft') {
      return res.status(400).json({ error: { message: 'Approved or superseded scope versions are immutable.', code: 'IMMUTABLE_SCOPE' } });
    }

    const newContent = req.body.content || req.body;
    db.prepare('UPDATE scope_versions SET content = ? WHERE id = ?').run(JSON.stringify(newContent), sv.id);
    const updated = db.prepare('SELECT * FROM scope_versions WHERE id = ?').get(sv.id);
    res.json({ scope: { ...updated, content: JSON.parse(updated.content) } });
  } catch (err) {
    next(err);
  }
});

function approveVersion(db, projectId, versionRow, approvedBy = 'user') {
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(`UPDATE scope_versions SET status = 'superseded' WHERE project_id = ? AND status = 'approved' AND id != ?`)
      .run(projectId, versionRow.id);
    db.prepare(`UPDATE scope_versions SET status = 'approved', approved_by = ?, critical_values_confirmed = 1, approved_at = datetime('now') WHERE id = ?`)
      .run(approvedBy, versionRow.id);
    db.prepare(`UPDATE projects SET status = 'approved', updated_at = datetime('now') WHERE id = ?`)
      .run(projectId);
    db.exec('COMMIT');
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch { /* ignore */ }
    throw err;
  }

  const approved = db.prepare('SELECT * FROM scope_versions WHERE id = ?').get(versionRow.id);
  return { ...approved, content: JSON.parse(approved.content) };
}

// POST /api/projects/:projectId/scope/approve — approve latest scope
router.post('/approve', requireParam('projectId'), (req, res, next) => {
  try {
    const db = getDb();
    const latest = db.prepare('SELECT * FROM scope_versions WHERE project_id = ? ORDER BY version DESC LIMIT 1').get(req.params.projectId);
    if (!latest) {
      return res.status(404).json({ error: { message: 'No scope found to approve', code: 'NOT_FOUND' } });
    }
    const scope = approveVersion(db, req.params.projectId, latest, req.body?.approved_by || 'user');
    res.json({ scope });
  } catch (err) {
    next(err);
  }
});

// POST /api/projects/:projectId/scope/:versionId/approve — approve specific version
router.post('/:versionId/approve', requireParam('projectId', 'versionId'), (req, res, next) => {
  try {
    const db = getDb();
    const sv = db.prepare('SELECT * FROM scope_versions WHERE id = ? AND project_id = ?').get(req.params.versionId, req.params.projectId);
    if (!sv) {
      return res.status(404).json({ error: { message: 'Scope version not found', code: 'NOT_FOUND' } });
    }
    const scope = approveVersion(db, req.params.projectId, sv, req.body?.approved_by || 'user');
    res.json({ scope });
  } catch (err) {
    next(err);
  }
});

export default router;
