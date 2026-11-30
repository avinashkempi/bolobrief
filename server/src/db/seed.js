import { randomUUID } from 'crypto';
import { initDatabase, closeDatabase } from './schema.js';
import { getDemoExtraction, getDemoScope, getDemoComparison, getDemoTranscription } from '../services/demo.js';

export function seedDemoData(db) {
  const count = db.prepare('SELECT COUNT(*) AS cnt FROM projects').get().cnt;
  if (count > 0) {
    return { seeded: false, message: 'Database already contains projects' };
  }

  const projectId = randomUUID();
  const convoId = randomUUID();
  const userMsgId = randomUUID();
  const aiMsgId = randomUUID();
  const scopeId = randomUUID();
  const changeId = randomUUID();

  const transcript = getDemoTranscription('en-IN').text;
  const extraction = getDemoExtraction(transcript);
  const scope = getDemoScope();
  const newReqText = 'The client now wants a multi-vendor marketplace with separate seller dashboards, product reviews, and improved mobile performance.';
  const comparison = getDemoComparison(newReqText, scope);

  db.prepare(`
    INSERT INTO projects (id, name, description, language, status)
    VALUES (?, ?, ?, 'en-IN', 'approved')
  `).run(
    projectId,
    extraction.project_name,
    'E-commerce platform for a Bengaluru textile business with UPI payments, GST invoicing, and WhatsApp order notifications.'
  );

  db.prepare(`
    INSERT INTO conversations (id, project_id, type)
    VALUES (?, ?, 'initial')
  `).run(convoId, projectId);

  db.prepare(`
    INSERT INTO messages (id, conversation_id, role, content, language)
    VALUES (?, ?, 'user', ?, 'en-IN')
  `).run(userMsgId, convoId, transcript);

  db.prepare(`
    INSERT INTO messages (id, conversation_id, role, content, language)
    VALUES (?, ?, 'assistant', ?, 'en-IN')
  `).run(aiMsgId, convoId, extraction.follow_up_question);

  const insertReq = db.prepare(`
    INSERT INTO requirements (id, project_id, category, description, priority, status, source_message_id)
    VALUES (?, ?, ?, ?, ?, 'confirmed', ?)
  `);
  for (const f of extraction.features) {
    insertReq.run(randomUUID(), projectId, 'feature', `${f.name}: ${f.description}`, f.priority, userMsgId);
  }

  db.prepare(`
    INSERT INTO scope_versions (id, project_id, version, content, status, approved_at)
    VALUES (?, ?, 1, ?, 'approved', datetime('now'))
  `).run(scopeId, projectId, JSON.stringify(scope));

  db.prepare(`
    INSERT INTO change_requests (id, project_id, scope_version_id, original_text, analysis, change_document, status)
    VALUES (?, ?, ?, ?, ?, ?, 'pending')
  `).run(
    changeId,
    projectId,
    scopeId,
    newReqText,
    JSON.stringify({
      classifications: comparison.classifications,
      overall_assessment: comparison.overall_assessment,
    }),
    JSON.stringify(comparison.change_request)
  );

  return { seeded: true, projectId };
}

// Run directly if invoked via `node src/db/seed.js`
if (import.meta.url === `file://${process.argv[1]}`) {
  const db = initDatabase();
  const res = seedDemoData(db);
  console.log('[SEED]', res);
  closeDatabase();
}
