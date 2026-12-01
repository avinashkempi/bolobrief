import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join, resolve } from 'path';

const tempDir = mkdtempSync(join(tmpdir(), 'bolobrief-p5-'));
process.env.DB_PATH = join(tempDir, 'test-p5.db');
process.env.UPLOAD_DIR = join(tempDir, 'uploads');
process.env.DEMO_MODE = 'on';

const { createApp } = await import('../src/index.js');
const { closeDatabase } = await import('../src/db/schema.js');

describe('Phase 5 — Technical Feasibility Investigation', () => {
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

  it('investigates feasibility against a read-only local repo and distinguishes unverified general analysis', async () => {
    const pRes = await fetch(`${baseUrl}/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Feasibility Test Project', language: 'en-IN' }),
    });
    const { project } = await pRes.json();

    // 1. Without repository_ref -> repo_connected: false
    const noRepoRes = await fetch(`${baseUrl}/projects/${project.id}/feasibility/investigate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'Can we support multi-level scope approvals?' }),
    });
    assert.equal(noRepoRes.status, 201);
    const { investigation: invNoRepo } = await noRepoRes.json();
    assert.equal(invNoRepo.report.repo_connected, false);
    assert.equal(invNoRepo.report.verified_findings.length, 0);

    // 2. With local read-only repository_ref -> cites real files & line numbers
    const localRepo = resolve(process.cwd(), 'src');
    const repoRes = await fetch(`${baseUrl}/projects/${project.id}/feasibility/investigate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question: 'Can scope routes support immutable baseline approval?',
        repository_ref: localRepo,
      }),
    });
    assert.equal(repoRes.status, 201);
    const { investigation: invRepo } = await repoRes.json();
    assert.equal(invRepo.report.repo_connected, true);
    assert.ok(invRepo.report.verified_findings.length > 0);
    assert.ok(invRepo.report.verified_findings[0].file_path);
    assert.ok(invRepo.report.verified_findings[0].start_line >= 1);

    // 3. List persisted investigations
    const listRes = await fetch(`${baseUrl}/projects/${project.id}/feasibility`);
    assert.equal(listRes.status, 200);
    const { investigations } = await listRes.json();
    assert.equal(investigations.length, 2);
  });
});
