import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { tmpdir } from 'os';
import { join } from 'path';
import { unlinkSync } from 'fs';

const testDb = join(tmpdir(), `bolobrief-phase2-${Date.now()}.db`);
process.env.DB_PATH = testDb;
process.env.DEMO_MODE = 'on';

const { createApp } = await import('../src/index.js');
const { closeDatabase } = await import('../src/db/schema.js');
const { ExtractionSchema, ScopeSchema, ComparisonSchema } = await import('../src/schemas/aiSchemas.js');
const { detectCriticalValues } = await import('../src/utils/criticalValues.js');

let server;
let baseUrl;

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

describe('Phase 2 — Requirement & Scope Integrity', () => {
  it('detectCriticalValues extracts budgets, deadlines, and quantities', () => {
    const found = detectCriticalValues('Budget is ₹2.5 lakhs for 500 SKUs within 6 weeks.');
    assert.ok(found.some((v) => v.type === 'budget'));
    assert.ok(found.some((v) => v.type === 'deadline'));
    assert.ok(found.some((v) => v.type === 'quantity'));
  });

  it('Zod schemas validate valid payloads and reject malformed payloads', () => {
    const bad = ExtractionSchema.safeParse({ project_name: '' });
    assert.equal(bad.success, false);

    const goodScope = ScopeSchema.safeParse({ project_overview: 'Valid overview' });
    assert.equal(goodScope.success, true);

    const badComp = ComparisonSchema.safeParse({ classifications: [{ aspect: 'x', classification: 'invalid_enum', explanation: 'y' }] });
    assert.equal(badComp.success, false);
  });

  it('enforces approved baseline, provenance updates, and concurrent baseline conflict guard', async () => {
    // 1. Create project & extract requirements
    const projRes = await fetch(`${baseUrl}/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Phase 2 Integrity Test', language: 'en-IN' }),
    });
    const { project } = await projRes.json();

    const msgRes = await fetch(`${baseUrl}/projects/${project.id}/conversations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Need an inventory app for 200 SKUs in 4 weeks under ₹1.5 lakhs.' }),
    });
    assert.equal(msgRes.status, 200);
    const msgData = await msgRes.json();
    assert.ok(msgData.critical_values.length >= 2);
    assert.ok(msgData.requirements.every((r) => ['confirmed', 'inferred', 'assumed', 'client-approved'].includes(r.provenance)));

    // 2. Update requirement provenance to client-approved
    const reqId = msgData.requirements[0].id;
    const patchRes = await fetch(`${baseUrl}/projects/${project.id}/requirements/${reqId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provenance: 'client-approved' }),
    });
    assert.equal(patchRes.status, 200);
    const { requirement: updatedReq } = await patchRes.json();
    assert.equal(updatedReq.provenance, 'client-approved');
    assert.ok(updatedReq.confirmed_at);

    // 3. Generate draft scope — change analysis MUST fail until approved
    const genRes = await fetch(`${baseUrl}/projects/${project.id}/scope/generate`, { method: 'POST' });
    assert.equal(genRes.status, 201);

    const draftChangeRes = await fetch(`${baseUrl}/projects/${project.id}/changes/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Add multi-vendor marketplace.' }),
    });
    assert.equal(draftChangeRes.status, 400);
    const draftErr = await draftChangeRes.json();
    assert.equal(draftErr.error.code, 'NO_APPROVED_BASELINE');

    // 4. Approve v1 scope
    const appRes = await fetch(`${baseUrl}/projects/${project.id}/scope/approve`, { method: 'POST' });
    assert.equal(appRes.status, 200);
    const { scope: v1 } = await appRes.json();

    // 5. Analyze two concurrent change requests against v1
    const cr1Res = await fetch(`${baseUrl}/projects/${project.id}/changes/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Add multi-vendor marketplace.' }),
    });
    const cr2Res = await fetch(`${baseUrl}/projects/${project.id}/changes/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Add product reviews.' }),
    });
    const { change: cr1 } = await cr1Res.json();
    const { change: cr2 } = await cr2Res.json();
    assert.equal(cr1.baseline_scope_version_id, v1.id);
    assert.equal(cr2.baseline_scope_version_id, v1.id);

    // 6. Approve cr1 -> creates v2 approved scope with full revision metadata
    const appCr1 = await fetch(`${baseUrl}/projects/${project.id}/changes/${cr1.id}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(appCr1.status, 200);
    const { new_scope: v2 } = await appCr1.json();
    assert.equal(v2.version, 2);
    assert.equal(v2.parent_version_id, v1.id);
    assert.equal(v2.change_request_id, cr1.id);
    assert.ok(v2.content.revision_metadata);

    // 7. Approving stale cr2 (still pointing to v1) MUST fail with 409 BASELINE_CONFLICT
    const appCr2 = await fetch(`${baseUrl}/projects/${project.id}/changes/${cr2.id}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(appCr2.status, 409);
    const conflictErr = await appCr2.json();
    assert.equal(conflictErr.error.code, 'BASELINE_CONFLICT');

    // 8. Superseded scope v1 MUST also be immutable
    const editSuperseded = await fetch(`${baseUrl}/projects/${project.id}/scope/${v1.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: { project_overview: 'Tampered' } }),
    });
    assert.equal(editSuperseded.status, 400);
    const supersededErr = await editSuperseded.json();
    assert.equal(supersededErr.error.code, 'IMMUTABLE_SCOPE');

    // 9. Conflict classification and defer workflow
    const cr3Res = await fetch(`${baseUrl}/projects/${project.id}/changes/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Remove GST invoicing (conflict with agreed v1 scope).' }),
    });
    assert.equal(cr3Res.status, 201);
    const { change: cr3 } = await cr3Res.json();
    assert.equal(cr3.analysis.classifications[0].classification, 'conflict');

    const deferRes = await fetch(`${baseUrl}/projects/${project.id}/changes/${cr3.id}/defer`, {
      method: 'POST',
    });
    assert.equal(deferRes.status, 200);
    const { change: deferredCr } = await deferRes.json();
    assert.equal(deferredCr.status, 'deferred');
  });
});
