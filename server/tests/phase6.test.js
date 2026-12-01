import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

const tempDir = mkdtempSync(join(tmpdir(), 'bolobrief-p6-'));
process.env.DB_PATH = join(tempDir, 'test-p6.db');
process.env.UPLOAD_DIR = join(tempDir, 'uploads');
process.env.DEMO_MODE = 'on';

const { createApp } = await import('../src/index.js');
const { closeDatabase, getDb } = await import('../src/db/schema.js');

describe('Phase 6 — Stakeholder Review Links', () => {
  let server;
  let baseUrl;

  before(async () => {
    const app = createApp();
    await new Promise((resolveFn) => {
      server = app.listen(0, () => {
        baseUrl = `http://127.0.0.1:${server.address().port}/api`;
        resolveFn();
      });
    });
  });

  after(async () => {
    if (server) await new Promise((resolveFn) => server.close(resolveFn));
    closeDatabase();
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('creates expiring/revocable review links, records attributed responses, and blocks revoked/expired access', async () => {
    const pRes = await fetch(`${baseUrl}/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Stakeholder Review Project', language: 'en-IN' }),
    });
    const { project } = await pRes.json();

    await fetch(`${baseUrl}/projects/${project.id}/scope/generate`, { method: 'POST' });
    await fetch(`${baseUrl}/projects/${project.id}/scope/approve`, { method: 'POST' });

    // 1. Create review link
    const linkRes = await fetch(`${baseUrl}/projects/${project.id}/review-links`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ expires_in_hours: 24, allow_decision: true }),
    });
    assert.equal(linkRes.status, 201);
    const { link } = await linkRes.json();
    assert.ok(link.token);

    // 2. Public GET returns read-only scope
    const pubGet = await fetch(`${baseUrl}/review/${link.token}`);
    assert.equal(pubGet.status, 200);
    const pubData = await pubGet.json();
    assert.equal(pubData.project.name, 'Stakeholder Review Project');
    assert.equal(pubData.scope.version, 1);

    // 3. Submit attributed approval response
    const respRes = await fetch(`${baseUrl}/review/${link.token}/respond`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reviewer_name: 'Priya Sharma',
        decision: 'approved',
        comment: 'Looks accurate.',
      }),
    });
    assert.equal(respRes.status, 201);
    const { response } = await respRes.json();
    assert.equal(response.reviewer_name, 'Priya Sharma');
    assert.equal(response.decision, 'approved');

    // 4. Revoke link -> subsequent GET returns 410 LINK_REVOKED
    const revRes = await fetch(`${baseUrl}/projects/${project.id}/review-links/${link.id}/revoke`, {
      method: 'POST',
    });
    assert.equal(revRes.status, 200);

    const afterRevoke = await fetch(`${baseUrl}/review/${link.token}`);
    assert.equal(afterRevoke.status, 410);
    const revErr = await afterRevoke.json();
    assert.equal(revErr.error.code, 'LINK_REVOKED');

    // 5. Expired link -> returns 410 LINK_EXPIRED
    const link2Res = await fetch(`${baseUrl}/projects/${project.id}/review-links`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ expires_in_hours: 24 }),
    });
    const { link: link2 } = await link2Res.json();
    getDb().prepare(`UPDATE review_links SET expires_at = '2000-01-01T00:00:00.000Z' WHERE id = ?`).run(link2.id);

    const afterExpire = await fetch(`${baseUrl}/review/${link2.token}`);
    assert.equal(afterExpire.status, 410);
    const expErr = await afterExpire.json();
    assert.equal(expErr.error.code, 'LINK_EXPIRED');
  });
});
