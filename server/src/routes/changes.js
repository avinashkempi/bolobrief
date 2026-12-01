import { Router } from 'express';
import { randomUUID } from 'crypto';
import { getDb } from '../db/schema.js';
import { requireParam } from '../middleware/validate.js';
import { buildComparisonPrompt } from '../prompts/comparison.js';
import { ComparisonSchema } from '../schemas/aiSchemas.js';
import { shouldUseDemoForLLM, callOllamaWithRetry, demo, simulateAiDelay } from '../services/ai-orchestrator.js';

const router = Router({ mergeParams: true });

// GET /api/projects/:projectId/changes — list all change requests
router.get('/', requireParam('projectId'), (req, res, next) => {
  try {
    const db = getDb();
    const changes = db.prepare(`
      SELECT * FROM change_requests WHERE project_id = ? ORDER BY created_at DESC
    `).all(req.params.projectId).map((cr) => ({
      ...cr,
      analysis: JSON.parse(cr.analysis),
      change_document: cr.change_document ? JSON.parse(cr.change_document) : null,
    }));

    res.json({ changes });
  } catch (err) {
    next(err);
  }
});

// POST /api/projects/:projectId/changes/analyze — analyze new client request against approved scope
router.post('/analyze', requireParam('projectId'), async (req, res, next) => {
  try {
    const db = getDb();
    const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(req.params.projectId);
    if (!project) {
      return res.status(404).json({ error: { message: 'Project not found', code: 'NOT_FOUND' } });
    }

    const requestText = (req.body.text || req.body.description || '').trim();
    if (!requestText) {
      return res.status(400).json({ error: { message: 'Request text or description is required', code: 'VALIDATION_ERROR' } });
    }

    // Require an explicitly approved scope baseline before comparison
    const baselineScope = db.prepare(`
      SELECT * FROM scope_versions WHERE project_id = ? AND status = 'approved' ORDER BY version DESC LIMIT 1
    `).get(project.id);

    if (!baselineScope) {
      return res.status(400).json({
        error: {
          message: 'Project must have an approved scope baseline before analyzing scope changes.',
          code: 'NO_APPROVED_BASELINE',
        },
      });
    }

    const scopeContent = JSON.parse(baselineScope.content);
    const useDemo = await shouldUseDemoForLLM();
    let comparison;
    let isDemo = useDemo;

    if (useDemo) {
      await simulateAiDelay(3000);
      comparison = demo.getDemoComparison(requestText, scopeContent);
    } else {
      const prompt = buildComparisonPrompt(requestText, scopeContent);
      const aiRes = await callOllamaWithRetry(prompt, { zodSchema: ComparisonSchema });
      if (!aiRes.success || !aiRes.parsed) {
        return res.status(502).json({
          error: {
            message: aiRes.error || 'LLM change analysis failed',
            code: 'LLM_ERROR',
          },
        });
      }
      comparison = aiRes.parsed;
    }

    // Persist the change request immediately with exact baseline_scope_version_id
    const changeId = randomUUID();
    const analysisPayload = {
      classifications: comparison.classifications || [],
      overall_assessment: comparison.overall_assessment || '',
    };
    const changeDoc = comparison.change_request || {};

    db.prepare(`
      INSERT INTO change_requests (id, project_id, scope_version_id, baseline_scope_version_id, original_text, analysis, change_document, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')
    `).run(
      changeId,
      project.id,
      baselineScope.id,
      baselineScope.id,
      requestText,
      JSON.stringify(analysisPayload),
      JSON.stringify(changeDoc)
    );

    const saved = db.prepare('SELECT * FROM change_requests WHERE id = ?').get(changeId);
    res.status(201).json({
      change: {
        ...saved,
        baseline_scope_version_id: saved.baseline_scope_version_id || saved.scope_version_id,
        analysis: JSON.parse(saved.analysis),
        change_document: JSON.parse(saved.change_document),
      },
      baseline_version: baselineScope.version,
      demo: isDemo,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/projects/:projectId/changes/:changeId/approve — approve change & create new scope version
router.post('/:changeId/approve', requireParam('projectId', 'changeId'), (req, res, next) => {
  try {
    const db = getDb();
    const cr = db.prepare('SELECT * FROM change_requests WHERE id = ? AND project_id = ?').get(req.params.changeId, req.params.projectId);
    if (!cr) {
      return res.status(404).json({ error: { message: 'Change request not found', code: 'NOT_FOUND' } });
    }
    if (cr.status !== 'pending') {
      return res.status(409).json({
        error: { message: `Change request has already been ${cr.status}.`, code: 'ALREADY_PROCESSED' },
      });
    }

    const expectedBaselineId = cr.baseline_scope_version_id || cr.scope_version_id;
    const currentApproved = db.prepare(`
      SELECT * FROM scope_versions WHERE project_id = ? AND status = 'approved' ORDER BY version DESC LIMIT 1
    `).get(req.params.projectId);

    if (!currentApproved || currentApproved.id !== expectedBaselineId) {
      return res.status(409).json({
        error: {
          message: 'The approved scope baseline has changed since this request was analyzed. Re-analyze against the latest approved baseline.',
          code: 'BASELINE_CONFLICT',
        },
      });
    }

    const baseContent = JSON.parse(currentApproved.content);
    const changeDoc = cr.change_document ? JSON.parse(cr.change_document) : {};
    const finalChangeDoc = req.body?.change_document || changeDoc;
    const approvedBy = req.body?.approved_by || 'user';
    const approvedAtIso = new Date().toISOString();

    // Build complete revised scope snapshot incorporating the approved change
    const newReqs = (finalChangeDoc.new_requirements || []).map((r, idx) => ({
      id: `CR-v${currentApproved.version + 1}-${idx + 1}`,
      title: typeof r === 'string' ? r.slice(0, 60) : 'Approved Change',
      description: typeof r === 'string' ? r : JSON.stringify(r),
      acceptance_criteria: ['Implemented and verified as part of approved change request'],
    }));

    const existingDeliverables = new Set(baseContent.deliverables || []);
    for (const r of finalChangeDoc.new_requirements || []) {
      if (typeof r === 'string' && r.trim()) existingDeliverables.add(r.trim());
    }

    const existingDeps = new Set(baseContent.technical_dependencies || []);
    for (const d of finalChangeDoc.technical_dependencies || []) {
      if (typeof d === 'string' && d.trim()) existingDeps.add(d.trim());
    }

    const updatedScopeContent = {
      ...baseContent,
      functional_requirements: [...(baseContent.functional_requirements || []), ...newReqs],
      deliverables: Array.from(existingDeliverables),
      technical_dependencies: Array.from(existingDeps),
      assumptions: [
        ...(baseContent.assumptions || []),
        ...(finalChangeDoc.assumptions || []),
      ],
      change_log: [
        ...(baseContent.change_log || []),
        {
          change_request_id: cr.id,
          baseline_scope_version_id: currentApproved.id,
          baseline_version: currentApproved.version,
          summary: cr.original_text,
          additional_work: finalChangeDoc.additional_work || '',
          additional_timeline: finalChangeDoc.estimated_additional_timeline,
          additional_budget: finalChangeDoc.proposed_additional_budget,
          approved_by: approvedBy,
          approved_at: approvedAtIso,
        },
      ],
      revision_metadata: {
        parent_scope_version_id: currentApproved.id,
        parent_version: currentApproved.version,
        change_request_id: cr.id,
        approved_by: approvedBy,
        approved_at: approvedAtIso,
      },
    };

    const maxRow = db.prepare('SELECT MAX(version) AS maxVer FROM scope_versions WHERE project_id = ?').get(req.params.projectId);
    const nextVersion = (maxRow?.maxVer || 0) + 1;
    const newScopeId = randomUUID();

    db.exec('BEGIN IMMEDIATE');
    try {
      // Re-verify baseline inside transaction to prevent concurrent overwrites
      const txApproved = db.prepare(`
        SELECT id FROM scope_versions WHERE project_id = ? AND status = 'approved' ORDER BY version DESC LIMIT 1
      `).get(req.params.projectId);
      if (!txApproved || txApproved.id !== expectedBaselineId) {
        db.exec('ROLLBACK');
        return res.status(409).json({
          error: {
            message: 'Concurrent baseline modification detected. Re-analyze against the latest approved baseline.',
            code: 'BASELINE_CONFLICT',
          },
        });
      }

      db.prepare(`UPDATE scope_versions SET status = 'superseded' WHERE project_id = ? AND status = 'approved'`)
        .run(req.params.projectId);
      db.prepare(`
        INSERT INTO scope_versions (id, project_id, version, content, status, parent_version_id, approved_by, change_request_id, critical_values_confirmed, approved_at)
        VALUES (?, ?, ?, ?, 'approved', ?, ?, ?, 1, datetime('now'))
      `).run(newScopeId, req.params.projectId, nextVersion, JSON.stringify(updatedScopeContent), currentApproved.id, approvedBy, cr.id);

      db.prepare(`UPDATE change_requests SET status = 'approved', change_document = ?, decided_at = datetime('now') WHERE id = ?`)
        .run(JSON.stringify(finalChangeDoc), cr.id);
      db.prepare(`UPDATE projects SET status = 'changed', updated_at = datetime('now') WHERE id = ?`)
        .run(req.params.projectId);
      db.exec('COMMIT');
    } catch (txErr) {
      try { db.exec('ROLLBACK'); } catch { /* ignore */ }
      throw txErr;
    }

    const updatedCr = db.prepare('SELECT * FROM change_requests WHERE id = ?').get(cr.id);
    const newScope = db.prepare('SELECT * FROM scope_versions WHERE id = ?').get(newScopeId);

    res.json({
      change: {
        ...updatedCr,
        baseline_scope_version_id: updatedCr.baseline_scope_version_id || updatedCr.scope_version_id,
        analysis: JSON.parse(updatedCr.analysis),
        change_document: JSON.parse(updatedCr.change_document),
      },
      new_scope: {
        ...newScope,
        content: JSON.parse(newScope.content),
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/projects/:projectId/changes/:changeId/reject
router.post('/:changeId/reject', requireParam('projectId', 'changeId'), (req, res, next) => {
  try {
    const db = getDb();
    const cr = db.prepare('SELECT * FROM change_requests WHERE id = ? AND project_id = ?').get(req.params.changeId, req.params.projectId);
    if (!cr) {
      return res.status(404).json({ error: { message: 'Change request not found', code: 'NOT_FOUND' } });
    }
    if (cr.status !== 'pending') {
      return res.status(409).json({
        error: { message: `Change request has already been ${cr.status}.`, code: 'ALREADY_PROCESSED' },
      });
    }

    db.prepare(`UPDATE change_requests SET status = 'rejected', decided_at = datetime('now') WHERE id = ?`).run(cr.id);
    const updatedCr = db.prepare('SELECT * FROM change_requests WHERE id = ?').get(cr.id);
    res.json({
      change: {
        ...updatedCr,
        baseline_scope_version_id: updatedCr.baseline_scope_version_id || updatedCr.scope_version_id,
        analysis: JSON.parse(updatedCr.analysis),
        change_document: updatedCr.change_document ? JSON.parse(updatedCr.change_document) : null,
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/projects/:projectId/changes/:changeId/defer
router.post('/:changeId/defer', requireParam('projectId', 'changeId'), (req, res, next) => {
  try {
    const db = getDb();
    const cr = db.prepare('SELECT * FROM change_requests WHERE id = ? AND project_id = ?').get(req.params.changeId, req.params.projectId);
    if (!cr) {
      return res.status(404).json({ error: { message: 'Change request not found', code: 'NOT_FOUND' } });
    }
    if (cr.status !== 'pending') {
      return res.status(409).json({
        error: { message: `Change request has already been ${cr.status}.`, code: 'ALREADY_PROCESSED' },
      });
    }

    db.prepare(`UPDATE change_requests SET status = 'deferred', decided_at = datetime('now') WHERE id = ?`).run(cr.id);
    const updatedCr = db.prepare('SELECT * FROM change_requests WHERE id = ?').get(cr.id);
    res.json({
      change: {
        ...updatedCr,
        baseline_scope_version_id: updatedCr.baseline_scope_version_id || updatedCr.scope_version_id,
        analysis: JSON.parse(updatedCr.analysis),
        change_document: updatedCr.change_document ? JSON.parse(updatedCr.change_document) : null,
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
