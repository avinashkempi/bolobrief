/**
 * Opt-in smoke test for hosted LLM and configured speech services.
 * Skips offline services cleanly without failing; fails only if a reachable service errors.
 */
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import config from '../src/utils/config.js';
import * as llm from '../src/services/llm.js';
import * as sttClient from '../src/services/stt-client.js';
import * as ttsClient from '../src/services/tts-client.js';
import { ExtractionSchema } from '../src/schemas/aiSchemas.js';
import { buildExtractionPrompt } from '../src/prompts/extraction.js';

async function smokeReview(provider) {
  const directory = mkdtempSync(join(tmpdir(), 'spot-provider-smoke-'));
  Object.assign(config, { dbPath: join(directory, 'review.db'), uploadDir: join(directory, 'uploads'), demoMode: 'off' });
  const { createApp } = await import('../src/index.js');
  const { closeDatabase } = await import('../src/db/schema.js');
  const server = createApp().listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/find-missing`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        input: 'The confirmed deadline for the update is Friday.',
        references: [{ id: 'comparison', type: 'other', text: 'The confirmed deadline for the same update is Monday.' }],
      }),
    });
    const { review, error } = await res.json();
    const conflict = review?.findings?.find(({ status, evidence }) => status === 'conflicting' &&
      evidence.some(({ sourceId, quote }) => sourceId === 'input' && quote.includes('Friday')) &&
      evidence.some(({ sourceId, quote }) => sourceId === 'reference:comparison' && quote.includes('Monday')));
    if (!res.ok || review?.workflowId !== 'general' || review.execution?.provider !== provider || !conflict) {
      throw new Error(`Express review did not return a hosted ${provider} finding citing both deadlines (${error?.code || res.status}).`);
    }
    console.log(`[PASS] Express review used ${review.execution.provider} (${review.execution.model}) and cited both conflicting deadlines.`);
  } finally {
    await new Promise(resolve => server.close(resolve));
    closeDatabase();
    rmSync(directory, { recursive: true, force: true });
  }
}

async function run() {
  console.log('=== Spot the Gap Live-Model Smoke Check ===');
  let failures = 0;
  const [provider] = process.argv.slice(2);
  if (provider) {
    if (!['groq', 'gemini'].includes(provider)) throw new Error('Choose groq or gemini.');
    if (!config[provider].keys.length) throw new Error(`No key configured for ${provider}.`);
    config.llm.primaryProvider = provider;
    config[provider === 'groq' ? 'gemini' : 'groq'].keys = [];
  }

  // 1. Hosted LLM
  const llmAvailable = await llm.isAvailable();
  const llmInfo = llm.getActiveProviderInfo();
  if (!llmAvailable) {
    console.log(`[SKIP] LLM (${llmInfo.provider}:${llmInfo.model}) is offline`);
  } else {
    console.log(`[RUN]  LLM (${llmInfo.provider}:${llmInfo.model}) extraction test...`);
    const res = await llm.chatJSON(
      buildExtractionPrompt('Prepare a written update with the decisions and open questions in three weeks. Confirm who will review it.', 'en-IN'),
      { schema: ExtractionSchema }
    );
    if (res.success && res.parsed?.project_name) {
      console.log(`[PASS] ${res.provider} (${res.model}) extracted project "${res.parsed.project_name}" with ${res.parsed.features?.length || 0} features`);
    } else {
      console.error(`[FAIL] LLM extraction failed: ${res.error}`);
      failures++;
    }
  }

  if (provider) {
    if (!failures) await smokeReview(provider);
    process.exitCode = failures ? 1 : 0;
    return;
  }

  // 2. STT (:8001 or Groq)
  const sttStatus = await sttClient.getStatus();
  if (!sttStatus.available) {
    console.log(`[SKIP] STT (${sttStatus.provider}) is offline`);
  } else {
    console.log(`[PASS] STT (${sttStatus.provider}:${sttStatus.model}) health check succeeded`);
  }

  // 3. TTS (:8002)
  const ttsStatus = await ttsClient.getStatus();
  if (!ttsStatus.available) {
    console.log(`[SKIP] TTS (${ttsStatus.provider}) is offline`);
  } else {
    console.log(`[RUN]  TTS (${ttsStatus.provider}) synthesis smoke test...`);
    const ttsRes = await ttsClient.synthesize('Hello from Spot the Gap.', 'en-IN');
    if (ttsRes.success && ttsRes.audio?.length > 100) {
      console.log(`[PASS] TTS synthesized ${ttsRes.audio.length} bytes (${ttsRes.contentType})`);
    } else {
      console.error(`[FAIL] TTS synthesis failed: ${ttsRes.error}`);
      failures++;
    }
  }

  if (failures > 0) process.exit(1);
}

run().catch((error) => {
  console.error(`[FAIL] ${error.message}`);
  process.exitCode = 1;
});
