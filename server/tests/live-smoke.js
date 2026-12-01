/**
 * Opt-in live-model smoke test for Ollama (LLM), local STT (:8001), and local TTS (:8002).
 * Skips offline services cleanly without failing; fails only if a reachable service errors.
 */
import * as llm from '../src/services/llm.js';
import * as sttClient from '../src/services/stt-client.js';
import * as ttsClient from '../src/services/tts-client.js';
import { ExtractionSchema } from '../src/schemas/aiSchemas.js';
import { buildExtractionPrompt } from '../src/prompts/extraction.js';

async function run() {
  console.log('=== BoloBrief Live-Model Smoke Check ===');
  let failures = 0;

  // 1. LLM (Ollama / Groq)
  const llmAvailable = await llm.isAvailable();
  const llmInfo = llm.getActiveProviderInfo();
  if (!llmAvailable) {
    console.log(`[SKIP] LLM (${llmInfo.provider}:${llmInfo.model}) is offline`);
  } else {
    console.log(`[RUN]  LLM (${llmInfo.provider}:${llmInfo.model}) extraction test...`);
    const res = await llm.chatJSON(
      buildExtractionPrompt('Need a 5-page React website with Razorpay UPI for ₹50,000 in 3 weeks.', 'en-IN'),
      { schema: ExtractionSchema }
    );
    if (res.success && res.parsed?.project_name) {
      console.log(`[PASS] LLM extracted project "${res.parsed.project_name}" with ${res.parsed.features?.length || 0} features`);
    } else {
      console.error(`[FAIL] LLM extraction failed: ${res.error}`);
      failures++;
    }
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
    const ttsRes = await ttsClient.synthesize('Hello from BoloBrief.', 'en-IN');
    if (ttsRes.success && ttsRes.audio?.length > 100) {
      console.log(`[PASS] TTS synthesized ${ttsRes.audio.length} bytes (${ttsRes.contentType})`);
    } else {
      console.error(`[FAIL] TTS synthesis failed: ${ttsRes.error}`);
      failures++;
    }
  }

  if (failures > 0) process.exit(1);
}

run();
