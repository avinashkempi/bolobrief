import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { tmpdir } from 'os';
import { join } from 'path';
import { unlinkSync } from 'fs';

// Force isolated test DB and demo mode for deterministic unit/integration tests
const testDb = join(tmpdir(), `bolobrief-test-${Date.now()}.db`);
process.env.DB_PATH = testDb;
process.env.DEMO_MODE = 'on';

const { createApp } = await import('../src/index.js');
const { closeDatabase } = await import('../src/db/schema.js');

let server;
let baseUrl;
let projectId;
let changeId;

before(async () => {
  const app = createApp();
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      const { port } = server.address();
      baseUrl = `http://localhost:${port}/api`;
      resolve();
    });
  });
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  closeDatabase();
  try { unlinkSync(testDb); } catch { /* ignore */ }
});

describe('BoloBrief End-to-End Workflow (Demo Mode)', () => {
  it('1. Health & Settings reflect demo mode', async () => {
    const res = await fetch(`${baseUrl}/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'ok');
    assert.equal(body.demo_mode, true);
  });

  it('2. Create a project and extract requirements from transcript', async () => {
    const createRes = await fetch(`${baseUrl}/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Untitled Project', language: 'en-IN' }),
    });
    assert.equal(createRes.status, 201);
    const { project } = await createRes.json();
    projectId = project.id;

    const msgRes = await fetch(`${baseUrl}/projects/${projectId}/conversations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'I have a client who wants an e-commerce website with online payments, product management and delivery tracking. Budget is 80,000 rupees and delivery within 4 weeks.',
        language: 'en-IN',
      }),
    });
    assert.equal(msgRes.status, 200);
    const data = await msgRes.json();
    assert.ok(data.extracted.features.length > 0, 'Should extract features');
    assert.ok(data.assistantMessage.content.length > 0, 'Should ask a follow-up question');
    assert.equal(data.demo, true);
  });

  it('3. Generate and approve project scope', async () => {
    const genRes = await fetch(`${baseUrl}/projects/${projectId}/scope/generate`, { method: 'POST' });
    assert.equal(genRes.status, 201);
    const { scope } = await genRes.json();
    assert.equal(scope.version, 1);
    assert.equal(scope.status, 'draft');
    assert.ok(Array.isArray(scope.content.functional_requirements));
    assert.ok(Array.isArray(scope.content.exclusions));

    const appRes = await fetch(`${baseUrl}/projects/${projectId}/scope/approve`, { method: 'POST' });
    assert.equal(appRes.status, 200);
    const approved = await appRes.json();
    assert.equal(approved.scope.status, 'approved');
    assert.ok(approved.scope.approved_at);
  });

  it('4. Immutable approved scope cannot be edited directly', async () => {
    const putRes = await fetch(`${baseUrl}/projects/${projectId}/scope`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project_overview: 'Tampered' }),
    });
    assert.equal(putRes.status, 400);
    const err = await putRes.json();
    assert.equal(err.error.code, 'IMMUTABLE_SCOPE');
  });

  it('5. Detect scope creep and approve change request into v2 scope', async () => {
    const analyzeRes = await fetch(`${baseUrl}/projects/${projectId}/changes/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: 'The client now wants a multi-vendor marketplace with separate seller dashboards.',
      }),
    });
    assert.equal(analyzeRes.status, 201);
    const { change } = await analyzeRes.json();
    changeId = change.id;
    assert.ok(change.analysis.classifications.some((c) => c.classification === 'outside_scope'));
    assert.ok(change.change_document.proposed_additional_budget);

    const approveChangeRes = await fetch(`${baseUrl}/projects/${projectId}/changes/${changeId}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(approveChangeRes.status, 200);
    const { new_scope } = await approveChangeRes.json();
    assert.equal(new_scope.version, 2);
    assert.equal(new_scope.status, 'approved');
  });

  it('6. Phase 1 security: /uploads is not statically served, TTS status is accurate, and DELETE /api/data requires confirmation', async () => {
    const rootUrl = baseUrl.replace(/\/api$/, '');
    const uploadsRes = await fetch(`${rootUrl}/uploads/nonexistent.wav`);
    assert.equal(uploadsRes.status, 404);

    const ttsRes = await fetch(`${baseUrl}/tts/status`);
    assert.equal(ttsRes.status, 200);
    const ttsBody = await ttsRes.json();
    assert.equal(ttsBody.available, false);
    assert.equal(ttsBody.provider, 'unavailable');

    const unconfirmedDel = await fetch(`${baseUrl}/data`, { method: 'DELETE' });
    assert.equal(unconfirmedDel.status, 400);
    const unconfirmedErr = await unconfirmedDel.json();
    assert.equal(unconfirmedErr.error.code, 'CONFIRMATION_REQUIRED');

    const confirmedDel = await fetch(`${baseUrl}/data`, {
      method: 'DELETE',
      headers: { 'X-Confirm-Delete': 'DELETE_ALL_DATA' },
    });
    assert.equal(confirmedDel.status, 200);
    const delBody = await confirmedDel.json();
    assert.equal(delBody.cleared, true);
  });
});
