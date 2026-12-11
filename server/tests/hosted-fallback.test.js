import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { z } from 'zod';

Object.assign(process.env, {
  GROQ_API_KEY_1: 'groq-first', GROQ_API_KEY_2: 'groq-second', GROQ_API_KEY_3: '',
  GROQ_API_KEY: ' groq-first ', GEMINI_API_KEY_1: 'gemini-invalid', GEMINI_API_KEY_2: 'gemini-first',
  GEMINI_API_KEY_3: 'gemini-second', GEMINI_API_KEY: '', DEMO_MODE: 'off', STT_PROVIDER: '',
});

const { default: config } = await import('../src/utils/config.js');
const { chatJSON, getActiveProviderInfo, isAvailable } = await import('../src/services/llm.js');
const { callLLMWithRetry } = await import('../src/services/ai-orchestrator.js');

async function listen(t, server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}`;
}

function geminiReply(data) {
  return { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(data) }] } }] };
}

test('text prefers Gemini, checks each key, and switches to Groq only after quota exhaustion', async t => {
  const calls = [];
  let mode = 'rotate';
  let geminiAttempts = 0;
  const mock = createServer(async (req, res) => {
    const key = req.headers['x-goog-api-key'] || req.headers.authorization?.split(' ')[1];
    calls.push(key);
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const body = JSON.parse(raw);
    res.setHeader('Content-Type', 'application/json');
    if (key.startsWith('groq')) {
      assert.equal(req.url, '/chat/completions');
      assert.equal(body.model, config.groq.model);
      assert.equal(body.response_format.type, 'json_object');
      if (key === 'groq-first' || mode === 'all-limited') res.writeHead(429, { 'Retry-After': '120' });
      return res.end(JSON.stringify({ choices: [{ message: { content: '{"answer":"groq"}' } }] }));
    }

    assert.equal(req.url, `/models/${config.gemini.model}:generateContent`);
    assert.match(body.systemInstruction.parts[0].text, /JSON/);
    assert.equal(body.generationConfig.responseMimeType, 'application/json');
    if (key === 'gemini-invalid') {
      res.writeHead(400);
      return res.end(JSON.stringify({ error: { details: [{ reason: 'API_KEY_INVALID' }] } }));
    }
    if (mode === 'service-error') {
      res.writeHead(503);
      return res.end('{}');
    }
    if (mode === 'gemini-limited' || (mode === 'rotate' && key === 'gemini-first')) {
      res.writeHead(429, { 'Retry-After': key === 'gemini-first' ? '120' : '240' });
      return res.end('{}');
    }
    geminiAttempts++;
    return res.end(JSON.stringify(geminiReply(geminiAttempts === 1 ? { wrong: 1 } : { answer: 'gemini' })));
  });
  config.groq.url = config.gemini.url = await listen(t, mock);
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);

  assert.deepEqual(config.groq.keys, ['groq-first', 'groq-second']);
  assert.equal(config.stt.provider, 'groq');
  const messages = [{ role: 'user', content: 'Check this example.' }];
  const review = await callLLMWithRetry(messages, { zodSchema: z.object({ answer: z.string() }) });
  assert.deepEqual(review.parsed, { answer: 'gemini' });
  assert.deepEqual(calls.splice(0), ['gemini-invalid', 'gemini-first', 'gemini-second', 'gemini-second']);

  mode = 'service-error';
  assert.match((await chatJSON(messages)).error, /503/);
  assert.deepEqual(calls.splice(0), ['gemini-second']);

  mode = 'gemini-limited';
  assert.equal((await chatJSON(messages)).provider, 'groq');
  assert.deepEqual(calls.splice(0), ['gemini-second', 'groq-first', 'groq-second']);
  assert.equal(getActiveProviderInfo().provider, 'groq');

  mode = 'all-limited';
  assert.equal((await chatJSON(messages)).success, false);
  assert.deepEqual(calls.splice(0), ['groq-second']);
  assert.equal(await isAvailable(), false);
  assert.equal((await chatJSON(messages)).success, false);
  assert.deepEqual(calls, []);

  now += 121_000;
  mode = 'recovered';
  assert.equal(getActiveProviderInfo().provider, 'gemini');
  assert.equal((await chatJSON(messages)).provider, 'gemini');
  assert.deepEqual(calls.splice(0), ['gemini-first']);

  const keys = config.gemini.keys;
  config.gemini.keys = ['gemini-invalid'];
  assert.equal((await chatJSON(messages)).success, false);
  assert.deepEqual(calls, []);
  config.gemini.keys = [];
  assert.equal((await chatJSON(messages)).success, false);
  assert.deepEqual(calls, []);
  config.gemini.keys = keys;
});

test('Express transcription uses Groq keys before sending audio to Gemini', async t => {
  config.groq.keys = ['speech-first', 'speech-second'];
  config.gemini.keys = ['google-speech-first', 'google-speech-second'];
  const calls = [];
  const audio = 'synthetic webm fixture';
  let mode = 'rotate';
  const mock = createServer(async (req, res) => {
    const key = req.headers['x-goog-api-key'] || req.headers.authorization?.split(' ')[1];
    calls.push(key);
    let body = '';
    for await (const chunk of req) body += chunk;
    res.setHeader('Content-Type', 'application/json');
    if (key.startsWith('speech-')) {
      assert.equal(req.url, '/audio/transcriptions');
      assert.match(req.headers['content-type'], /multipart\/form-data/);
      assert.match(body, /Content-Type: audio\/webm/);
      assert.ok(body.includes(config.groq.sttModel));
      assert.ok(body.includes(audio));
      if (mode === 'bad-audio') res.writeHead(400);
      else if (mode === 'all-limited' || (mode === 'rotate' && key === 'speech-first')) {
        res.writeHead(429, { 'Retry-After': '5' });
      }
      return res.end(JSON.stringify({ text: 'ಐದು days', language: 'kannada' }));
    }

    assert.equal(req.url, `/models/${config.gemini.model}:generateContent`);
    const { contents, generationConfig } = JSON.parse(body);
    assert.deepEqual(contents[0].parts[1].inlineData, {
      mimeType: 'audio/webm', data: Buffer.from(audio).toString('base64'),
    });
    assert.equal(generationConfig.responseMimeType, 'application/json');
    if (key === 'google-speech-first') res.writeHead(429);
    return res.end(JSON.stringify(geminiReply({ text: 'पाँच days', language: 'hi' })));
  });

  config.groq.url = config.gemini.url = await listen(t, mock);
  const directory = mkdtempSync(join(tmpdir(), 'bolobrief-stt-keys-'));
  t.after(() => rmSync(directory, { force: true, recursive: true }));
  Object.assign(config, { dbPath: join(directory, 'test.db'), uploadDir: join(directory, 'uploads') });
  const { createApp } = await import('../src/index.js');
  const { closeDatabase } = await import('../src/db/schema.js');
  t.after(closeDatabase);
  const base = await listen(t, createServer(createApp()));
  const transcribe = async () => {
    const form = new FormData();
    form.append('audio', new Blob([audio], { type: 'audio/webm' }), 'test.webm');
    form.append('language', 'auto');
    const res = await fetch(`${base}/api/stt/transcribe`, { method: 'POST', body: form });
    return [res.status, await res.json()];
  };

  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  assert.deepEqual(await transcribe(), [200, { text: 'ಐದು days', language: 'kn-IN', confidence: null, demo: false }]);
  assert.deepEqual(calls.splice(0), ['speech-first', 'speech-second']);
  mode = 'bad-audio';
  assert.equal((await transcribe())[0], 502);
  assert.deepEqual(calls.splice(0), ['speech-second']);
  mode = 'all-limited';
  assert.deepEqual(await transcribe(), [200, { text: 'पाँच days', language: 'hi-IN', confidence: null, demo: false }]);
  assert.deepEqual(calls.splice(0), ['speech-second', 'google-speech-first', 'google-speech-second']);

  const health = await (await fetch(`${base}/api/health`)).json();
  assert.deepEqual(health.details.stt, {
    available: true, provider: 'gemini', model: config.gemini.model, mode: 'external',
  });
  assert.deepEqual(await transcribe(), [200, { text: 'पाँच days', language: 'hi-IN', confidence: null, demo: false }]);
  assert.deepEqual(calls.splice(0), ['google-speech-second']);
  now += 6000;
  mode = 'recovered';
  assert.equal((await transcribe())[1].language, 'kn-IN');
  assert.deepEqual(calls, ['speech-first']);
});

test('Gemini surfaces detailed errors, forwards responseSchema, and rotates on blocked keys', async t => {
  config.gemini.keys = ['gemini-blocked', 'gemini-ok'];
  const calls = [];
  let sawSchema = null;
  const mock = createServer(async (req, res) => {
    const key = req.headers['x-goog-api-key'];
    calls.push(key);
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const body = JSON.parse(raw);
    sawSchema = body.generationConfig?.responseSchema || null;
    res.setHeader('Content-Type', 'application/json');
    if (key === 'gemini-blocked') {
      res.writeHead(403);
      return res.end(JSON.stringify({
        error: { message: 'IP not allowed', details: [{ reason: 'API_KEY_IP_ADDRESS_BLOCKED' }] },
      }));
    }
    return res.end(JSON.stringify(geminiReply({ ok: true })));
  });
  config.gemini.url = await listen(t, mock);

  const responseSchema = { type: 'OBJECT', properties: { ok: { type: 'BOOLEAN' } }, required: ['ok'] };
  const okRes = await chatJSON([{ role: 'user', content: 'hi' }], { responseSchema });
  assert.equal(okRes.success, true);
  assert.deepEqual(okRes.parsed, { ok: true });
  assert.deepEqual(sawSchema, responseSchema);
  assert.deepEqual(calls.splice(0), ['gemini-blocked', 'gemini-ok']);

  config.gemini.keys = ['gemini-blocked'];
  const errRes = await chatJSON([{ role: 'user', content: 'hi' }]);
  assert.equal(errRes.success, false);
  assert.equal(calls.length, 0);
});
