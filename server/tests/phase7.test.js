import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { tmpdir } from 'os';
import { join } from 'path';
import { unlinkSync } from 'fs';
import { z } from 'zod';

const testDb = join(tmpdir(), `bolobrief-phase7-${Date.now()}.db`);
process.env.DB_PATH = testDb;
process.env.DEMO_MODE = 'auto';
process.env.LLM_PROVIDER = 'local';
process.env.OLLAMA_URL = 'http://127.0.0.1:59999';
process.env.STT_URL = 'http://127.0.0.1:59998';
process.env.TTS_URL = 'http://127.0.0.1:59997';
process.env.RATE_LIMIT_MAX = '100';

const { createApp } = await import('../src/index.js');
const { closeDatabase } = await import('../src/db/schema.js');
const { createRateLimiter } = await import('../src/middleware/rateLimit.js');
const { callLLMWithRetry } = await import('../src/services/ai-orchestrator.js');
const { default: config } = await import('../src/utils/config.js');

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

describe('Phase 7 — Security, Rate Limiting, Export & AI Failure Handling', () => {
  it('createRateLimiter enforces max requests and sets X-RateLimit headers', () => {
    const limiter = createRateLimiter({ windowMs: 10_000, max: 2 });
    const makeRes = () => {
      const headers = {};
      return {
        headers,
        statusCode: 200,
        body: null,
        setHeader(k, v) { headers[k] = v; },
        status(code) { this.statusCode = code; return this; },
        json(payload) { this.body = payload; return this; },
      };
    };

    const req = { ip: '127.0.0.1' };
    let nextCalls = 0;

    const r1 = makeRes();
    limiter(req, r1, () => { nextCalls += 1; });
    assert.equal(nextCalls, 1);
    assert.equal(r1.headers['X-RateLimit-Remaining'], '1');

    const r2 = makeRes();
    limiter(req, r2, () => { nextCalls += 1; });
    assert.equal(nextCalls, 2);
    assert.equal(r2.headers['X-RateLimit-Remaining'], '0');

    const r3 = makeRes();
    limiter(req, r3, () => { nextCalls += 1; });
    assert.equal(nextCalls, 2);
    assert.equal(r3.statusCode, 429);
    assert.equal(r3.body?.error?.code, 'RATE_LIMITED');
    assert.ok(r3.headers['Retry-After']);
  });

  it('GET /api/projects/:id/export returns complete project bundle and 404 for unknown project', async () => {
    const missing = await fetch(`${baseUrl}/projects/non-existent-id/export`);
    assert.equal(missing.status, 404);

    const createdRes = await fetch(`${baseUrl}/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Exportable App', language: 'en-IN' }),
    });
    assert.equal(createdRes.status, 201);
    const { project } = await createdRes.json();

    const msgRes = await fetch(`${baseUrl}/projects/${project.id}/conversations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'Build a clinic booking portal with budget ₹1,20,000 in 6 weeks.',
        language: 'en-IN',
      }),
    });
    assert.equal(msgRes.status, 200);

    const exportRes = await fetch(`${baseUrl}/projects/${project.id}/export`);
    assert.equal(exportRes.status, 200);
    const disposition = exportRes.headers.get('content-disposition') || '';
    assert.match(disposition, /attachment; filename="bolobrief-exportable-app\.json"/);

    const bundle = await exportRes.json();
    assert.ok(bundle.exported_at);
    assert.equal(bundle.project.id, project.id);
    assert.ok(Array.isArray(bundle.conversations) && bundle.conversations.length >= 1);
    assert.ok(Array.isArray(bundle.messages) && bundle.messages.length >= 2);
    assert.ok(Array.isArray(bundle.requirements));
    assert.ok(Array.isArray(bundle.scope_versions));
    assert.ok(Array.isArray(bundle.change_requests));
    assert.ok(Array.isArray(bundle.investigations));
    assert.ok(Array.isArray(bundle.review_responses));
  });

  it('callLLMWithRetry retries malformed/schema-invalid output and recovers on valid JSON', async () => {
    let callCount = 0;
    const mockOllama = http.createServer((req, res) => {
      let raw = '';
      req.on('data', (chunk) => { raw += chunk; });
      req.on('end', () => {
        callCount += 1;
        res.setHeader('Content-Type', 'application/json');
        const content = callCount === 1
          ? '{ invalid json'
          : JSON.stringify({ title: 'Recovered', count: 3 });
        res.end(JSON.stringify({
          model: config.ollama.model,
          created_at: new Date().toISOString(),
          message: { role: 'assistant', content },
          done: true,
        }));
      });
    });

    await new Promise((resolve) => mockOllama.listen(0, '127.0.0.1', resolve));
    const { port } = mockOllama.address();
    const prevUrl = config.ollama.url;
    const prevProvider = config.llm.provider;
    config.ollama.url = `http://127.0.0.1:${port}`;
    config.llm.provider = 'local';

    try {
      const schema = z.object({ title: z.string(), count: z.number() });
      const result = await callLLMWithRetry(
        [{ role: 'user', content: 'Return JSON' }],
        { zodSchema: schema }
      );
      assert.equal(result.success, true);
      assert.deepEqual(result.parsed, { title: 'Recovered', count: 3 });
      assert.equal(callCount, 2);
    } finally {
      config.ollama.url = prevUrl;
      config.llm.provider = prevProvider;
      await new Promise((resolve) => mockOllama.close(resolve));
    }
  });

  it('callLLMWithRetry fails cleanly when model returns empty content twice', async () => {
    let callCount = 0;
    const mockOllama = http.createServer((req, res) => {
      req.on('data', () => {});
      req.on('end', () => {
        callCount += 1;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({
          model: config.ollama.model,
          created_at: new Date().toISOString(),
          message: { role: 'assistant', content: '' },
          done: true,
        }));
      });
    });

    await new Promise((resolve) => mockOllama.listen(0, '127.0.0.1', resolve));
    const { port } = mockOllama.address();
    const prevUrl = config.ollama.url;
    const prevProvider = config.llm.provider;
    config.ollama.url = `http://127.0.0.1:${port}`;
    config.llm.provider = 'local';

    try {
      const result = await callLLMWithRetry([{ role: 'user', content: 'Return JSON' }]);
      assert.equal(result.success, false);
      assert.ok(result.error);
      assert.ok(callCount >= 1);
    } finally {
      config.ollama.url = prevUrl;
      config.llm.provider = prevProvider;
      await new Promise((resolve) => mockOllama.close(resolve));
    }
  });

  it('CORS allows loopback ports and same-host origins while rejecting external origins', async () => {
    const allowedOrigins = [
      'http://localhost:5173',
      'http://localhost:5174',
      'http://127.0.0.1:4173',
      'http://[::1]:5173',
      'https://bolobrief.vercel.app',
    ];

    for (const origin of allowedOrigins) {
      const res = await fetch(`${baseUrl}/projects`, {
        headers: { Origin: origin },
      });
      assert.equal(res.status, 200, `Expected 200 for allowed origin ${origin}`);
      assert.equal(res.headers.get('access-control-allow-origin'), origin);
    }

    const blockedRes = await fetch(`${baseUrl}/projects`, {
      headers: { Origin: 'https://evil.example.com' },
    });
    assert.equal(blockedRes.status, 403);
    const body = await blockedRes.json();
    assert.equal(body.error.code, 'CORS_FORBIDDEN');
    assert.equal(body.error.message, 'Origin not allowed by CORS');
  });
});
