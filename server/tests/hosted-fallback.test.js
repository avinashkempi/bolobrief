import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { z } from 'zod';

Object.assign(process.env, {
  GROQ_API_KEY_1: 'invalid', GROQ_API_KEY_2: 'limited', GROQ_API_KEY_3: 'healthy',
  GROQ_API_KEY: 'healthy', GEMINI_API_KEY_1: 'expired', GEMINI_API_KEY_2: 'working',
  GEMINI_API_KEY_3: '', GEMINI_API_KEY: '', DEMO_MODE: 'off', DB_PATH: ':memory:',
});
const { default: config } = await import('../src/utils/config.js');
const { chatJSON, getActiveProviderInfo, isAvailable } = await import('../src/services/llm.js');
const { callLLMWithRetry } = await import('../src/services/ai-orchestrator.js');

test('hosted fallback scopes rejection to the key, quota to the provider, and repairs JSON on Gemini', async t => {
  const calls = [];
  let quotaRecovered = false;
  let rejectRequest = false;
  let googleLimited = false;
  let geminiAttempts = 0;
  const server = createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const body = JSON.parse(raw);
    const key = req.headers['x-goog-api-key'] || req.headers.authorization?.split(' ')[1];
    calls.push(key);
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/chat/completions') {
      assert.equal(body.messages[0].role, 'system');
      assert.equal(body.response_format.type, 'json_object');
      if (key === 'invalid') res.writeHead(401);
      else if (!quotaRecovered) res.writeHead(429, { 'Retry-After': '120' });
      else if (rejectRequest) res.writeHead(400);
      return res.end(JSON.stringify({ choices: [{ message: { content: '{"answer":"groq"}' } }] }));
    }
    assert.equal(req.url, `/models/${config.gemini.model}:generateContent`);
    assert.match(body.systemInstruction.parts[0].text, /JSON/);
    assert.equal(body.generationConfig.responseMimeType, 'application/json');
    if (key === 'expired') {
      res.writeHead(400);
      return res.end(JSON.stringify({ error: { details: [{ reason: 'API_KEY_INVALID' }] } }));
    }
    if (googleLimited) {
      res.writeHead(429);
      return res.end('{}');
    }
    assert.equal(key, 'working');
    geminiAttempts++;
    const text = geminiAttempts === 1 ? '{"wrong":1}' : '{"answer":"gemini"}';
    return res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  config.groq.url = config.gemini.url = `http://127.0.0.1:${server.address().port}`;
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);

  assert.deepEqual(config.groq.keys, ['invalid', 'limited', 'healthy']);
  const messages = [{ role: 'user', content: 'Check this example.' }];
  const review = await callLLMWithRetry(messages, { zodSchema: z.object({ answer: z.string() }) });
  assert.deepEqual(review.parsed, { answer: 'gemini' });
  assert.deepEqual(calls, ['invalid', 'limited', 'expired', 'working', 'working']);
  assert.equal(getActiveProviderInfo().provider, 'gemini');
  googleLimited = true;
  assert.equal((await chatJSON(messages)).success, false);
  assert.equal(await isAvailable(), false);
  calls.length = 0;
  assert.equal((await chatJSON(messages)).success, false);
  assert.deepEqual(calls, []);
  now += 121_000;
  quotaRecovered = true;
  assert.equal((await chatJSON(messages)).provider, 'groq');
  rejectRequest = true;
  assert.equal((await chatJSON(messages)).success, false);
  assert.deepEqual(calls, ['limited', 'limited']);
});
