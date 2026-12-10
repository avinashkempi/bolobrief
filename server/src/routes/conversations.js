import { Router } from 'express';
import { randomUUID } from 'crypto';
import { getDb } from '../db/schema.js';
import { requireParam } from '../middleware/validate.js';
import { analyzeBrief, buildBriefFindings } from '../services/workflows/client-brief.js';
import { detectCriticalValues } from '../utils/criticalValues.js';
import { shouldUseDemoForLLM } from '../services/ai-orchestrator.js';

const router = Router({ mergeParams: true });

function getOrCreateConversation(db, projectId, type = 'initial') {
  let convo = db.prepare('SELECT * FROM conversations WHERE project_id = ? ORDER BY created_at ASC LIMIT 1').get(projectId);
  if (!convo) {
    const id = randomUUID();
    db.prepare('INSERT INTO conversations (id, project_id, type) VALUES (?, ?, ?)').run(id, projectId, type);
    convo = db.prepare('SELECT * FROM conversations WHERE id = ?').get(id);
  }
  return convo;
}

// GET /api/projects/:projectId/conversations
router.get('/', requireParam('projectId'), (req, res, next) => {
  try {
    const db = getDb();
    const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(req.params.projectId);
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

    res.json({ conversations, messages, requirements });
  } catch (err) {
    next(err);
  }
});

// POST /api/projects/:projectId/conversations — send a message (or initial transcript) and get AI response
router.post('/', requireParam('projectId'), async (req, res, next) => {
  try {
    const db = getDb();
    const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(req.params.projectId);
    if (!project) {
      return res.status(404).json({ error: { message: 'Project not found', code: 'NOT_FOUND' } });
    }

    const input = req.body?.message || req.body?.content;
    const text = typeof input === 'string' ? input.trim() : '';
    const language = req.body?.language || project.language || 'en-IN';
    const type = req.body?.type || 'clarification';

    if (!text) {
      return res.status(400).json({ error: { message: 'message is required', code: 'VALIDATION_ERROR' } });
    }

    const convo = getOrCreateConversation(db, project.id, type);
    const existingMessages = db.prepare('SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC, rowid ASC').all(convo.id);
    const isFirstMessage = existingMessages.length === 0;

    const userMsgId = randomUUID();
    let saving = false;
    const beginSave = () => {
      db.exec('BEGIN IMMEDIATE');
      saving = true;
      if (!db.prepare('SELECT id FROM projects WHERE id = ?').get(project.id)) {
        throw Object.assign(new Error('Project not found'), { status: 404, code: 'NOT_FOUND' });
      }
      const { count } = db.prepare('SELECT COUNT(*) AS count FROM messages WHERE conversation_id = ?').get(convo.id);
      if (count !== existingMessages.length) {
        throw Object.assign(new Error('The conversation has changed. Reopen it before sending again.'), { status: 409, code: 'CONVERSATION_CONFLICT' });
      }
      db.prepare(`INSERT INTO messages (id, conversation_id, role, content, language, original_transcript, demo)
        VALUES (?, ?, 'user', ?, ?, ?, ?)`)
        .run(userMsgId, convo.id, text, language,
          typeof req.body.original_transcript === 'string' ? req.body.original_transcript : null,
          Number(req.body.transcript_demo === true));
    };

    const existingReqs = db.prepare('SELECT * FROM requirements WHERE project_id = ?').all(project.id);
    const useDemo = await shouldUseDemoForLLM();

    let assistantText = '';
    let extractedData = null;
    let isDemo = useDemo;
    let readyForScope = false;

    try {
      if (isFirstMessage) {
        // Stage A -> B: Initial requirement extraction
        const aiRes = await analyzeBrief({ text, language, useDemo, delay: 2800 });
        if (!aiRes.success || !aiRes.parsed) {
          return res.status(502).json({ error: { message: aiRes.error || 'LLM requirement extraction failed', code: 'LLM_ERROR' } });
        }
        const extraction = aiRes.parsed;

        extractedData = extraction;
        beginSave();

        // Update project name if currently generic and AI extracted a better name
        if (extraction.project_name && (project.name === 'Untitled Project' || project.name.startsWith('New Project'))) {
          db.prepare('UPDATE projects SET name = ?, status = ?, updated_at = datetime(\'now\') WHERE id = ?')
            .run(extraction.project_name, 'clarifying', project.id);
        } else {
          db.prepare('UPDATE projects SET status = ?, updated_at = datetime(\'now\') WHERE id = ?')
            .run('clarifying', project.id);
        }

        // Persist extracted features & constraints as requirements with provenance
        const insertReq = db.prepare(`
          INSERT INTO requirements (id, project_id, category, description, priority, status, provenance, source_quote, critical_value_type, source_message_id)
          VALUES (?, ?, ?, ?, ?, 'identified', ?, ?, ?, ?)
        `);

        for (const feat of extraction.features || []) {
          insertReq.run(
            randomUUID(),
            project.id,
            'feature',
            `${feat.name}: ${feat.description}`,
            feat.priority || 'medium',
            feat.provenance || 'confirmed',
            feat.source_quote || null,
            null,
            userMsgId
          );
        }
        if (extraction.constraints?.budget && extraction.constraints.budget !== 'Not specified') {
          insertReq.run(randomUUID(), project.id, 'constraint', `Budget: ${extraction.constraints.budget}`, 'high', 'assumed', null, 'budget', userMsgId);
        }
        if (extraction.constraints?.timeline && extraction.constraints.timeline !== 'Not specified') {
          insertReq.run(randomUUID(), project.id, 'constraint', `Timeline: ${extraction.constraints.timeline}`, 'high', 'assumed', null, 'deadline', userMsgId);
        }

        assistantText = extraction.follow_up_question || 'Could you share any additional details about user roles or timeline?';
      } else {
        // Subsequent clarification turn
        const aiRes = await analyzeBrief({
          text, language, history: existingMessages, requirements: existingReqs, useDemo, delay: 2800,
        });
        if (!aiRes.success || !aiRes.parsed) {
          return res.status(502).json({ error: { message: aiRes.error || 'LLM clarification failed', code: 'LLM_ERROR' } });
        }
        const clarification = aiRes.parsed;

        extractedData = clarification;
        beginSave();
        readyForScope = Boolean(clarification.ready_for_scope);

        // Save any newly discovered requirements with provenance
        if (Array.isArray(clarification.new_requirements) && clarification.new_requirements.length) {
          const insertReq = db.prepare(`
            INSERT INTO requirements (id, project_id, category, description, priority, status, provenance, source_quote, critical_value_type, source_message_id)
            VALUES (?, ?, ?, ?, ?, 'identified', ?, ?, ?, ?)
          `);
          for (const nr of clarification.new_requirements) {
            if (nr.description) {
              insertReq.run(
                randomUUID(),
                project.id,
                nr.category || 'feature',
                nr.description,
                nr.priority || 'medium',
                nr.provenance || 'confirmed',
                nr.source_quote || null,
                null,
                userMsgId
              );
            }
          }
        }

        assistantText = clarification.question || 'Thank you! We have enough detail to generate your project scope.';
      }

      const sourceTexts = [...existingMessages.filter((m) => m.role === 'user').map((m) => m.content), text];
      const findings = buildBriefFindings(extractedData, sourceTexts);
      // Save the assistant turn and its review together with the source and requirements.
      const assistantMsgId = randomUUID();
      db.prepare(`
        INSERT INTO messages (id, conversation_id, role, content, language, review_checks, demo)
        VALUES (?, ?, 'assistant', ?, ?, ?, ?)
      `).run(assistantMsgId, convo.id, assistantText, language, JSON.stringify(findings), Number(isDemo));
      db.exec('COMMIT');
      saving = false;

      const userMessage = db.prepare('SELECT * FROM messages WHERE id = ?').get(userMsgId);
      const assistantMessage = db.prepare('SELECT * FROM messages WHERE id = ?').get(assistantMsgId);
      const requirements = db.prepare('SELECT * FROM requirements WHERE project_id = ? ORDER BY created_at ASC').all(project.id);
      const updatedProject = db.prepare('SELECT * FROM projects WHERE id = ?').get(project.id);
      const critical_values = detectCriticalValues(text);

      res.json({
        conversation_id: convo.id,
        userMessage,
        assistantMessage,
        extracted: extractedData,
        requirements,
        critical_values,
        project: updatedProject,
        ready_for_scope: readyForScope,
        demo: isDemo,
      });
    } finally {
      if (saving) db.exec('ROLLBACK');
    }
  } catch (err) {
    next(err);
  }
});

// GET /api/projects/:projectId/conversations/:id
router.get('/:id', requireParam('projectId', 'id'), (req, res, next) => {
  try {
    const db = getDb();
    const convo = db.prepare('SELECT * FROM conversations WHERE id = ? AND project_id = ?').get(req.params.id, req.params.projectId);
    if (!convo) {
      return res.status(404).json({ error: { message: 'Conversation not found', code: 'NOT_FOUND' } });
    }
    const messages = db.prepare('SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC, rowid ASC').all(convo.id);
    res.json({ conversation: convo, messages });
  } catch (err) {
    next(err);
  }
});

export default router;
