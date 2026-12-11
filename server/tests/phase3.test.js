import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { tmpdir } from 'os';
import { join } from 'path';
import { unlinkSync } from 'fs';

const testDb = join(tmpdir(), `bolobrief-phase3-${Date.now()}.db`);
process.env.DB_PATH = testDb;
// Simulate missing local services with DEMO_MODE=auto and independent speech provider
process.env.DEMO_MODE = 'auto';
process.env.GROQ_API_KEY = '';
process.env.STT_PROVIDER = '';
process.env.GROQ_URL = 'http://127.0.0.1:59999';
process.env.STT_URL = 'http://127.0.0.1:59998';
process.env.TTS_URL = 'http://127.0.0.1:59997';

const { default: config } = await import('../src/utils/config.js');
const { createApp } = await import('../src/index.js');
const { closeDatabase } = await import('../src/db/schema.js');
const { detectCriticalValues } = await import('../src/utils/criticalValues.js');

let server;
let baseUrl;

// Minimal valid 16-byte WAV header + 2 bytes silence
function makeSilentWavBlob() {
  const buf = Buffer.alloc(46);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(38, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(16000, 24);
  buf.writeUInt32LE(32000, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(2, 40);
  return new Blob([buf], { type: 'audio/wav' });
}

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

describe('Phase 3 — Voice & Model Reliability', () => {
  it('keeps STT_PROVIDER independent from the hosted LLM provider', () => {
    assert.deepEqual(config.groq.keys, []);
    assert.deepEqual(config.gemini.keys, []);
    assert.equal(config.stt.provider, 'local');
  });

  it('starts in demo fallback when models are missing and exposes active provider/model details', async () => {
    const res = await fetch(`${baseUrl}/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.demo_mode, true);
    assert.equal(body.details.llm.mode, 'demo');
    assert.equal(body.details.stt.mode, 'demo');
    assert.equal(body.details.tts.mode, 'browser-fallback');
    assert.ok(body.details.llm.model);
    assert.ok(body.details.stt.model);
  });

  it('supports multilingual transcription fallback for English, Kannada, and Hindi', async () => {
    for (const lang of ['en-IN', 'kn-IN', 'hi-IN']) {
      const fd = new FormData();
      fd.append('audio', makeSilentWavBlob(), 'sample.wav');
      fd.append('language', lang);

      const res = await fetch(`${baseUrl}/stt/transcribe`, { method: 'POST', body: fd });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.demo, true);
      assert.equal(body.language, lang);
      assert.ok(body.text.length > 20);
    }
  });

  it('preserves Kannada-English and Hindi-English code-switching and detects critical values', async () => {
    const kanglish = 'Namaskara, namage UPI mattu GST invoicing iro e-commerce app beku. Budget ₹2.5 lakhs, 6 weeks nalli.';
    const hinglish = 'Humein WhatsApp integration aur 300 SKUs ke liye store chahiye, budget ₹3 lakhs aur 8 weeks timeline.';

    const knCritical = detectCriticalValues(kanglish);
    const hiCritical = detectCriticalValues(hinglish);
    assert.ok(knCritical.some((v) => v.type === 'budget'));
    assert.ok(knCritical.some((v) => v.type === 'deadline'));
    assert.ok(hiCritical.some((v) => v.type === 'quantity'));

    const projRes = await fetch(`${baseUrl}/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Code-Switch Test', language: 'kn-IN' }),
    });
    const { project } = await projRes.json();

    const msgRes = await fetch(`${baseUrl}/projects/${project.id}/conversations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: kanglish, language: 'kn-IN' }),
    });
    assert.equal(msgRes.status, 200);
    const msgBody = await msgRes.json();
    assert.equal(msgBody.userMessage.content, kanglish);
    assert.ok(msgBody.critical_values.length >= 2);
  });
});
