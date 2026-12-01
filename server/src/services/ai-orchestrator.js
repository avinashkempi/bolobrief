import config from '../utils/config.js';
import { getDb } from '../db/schema.js';
import * as llm from './llm.js';
import * as sttClient from './stt-client.js';
import * as ttsClient from './tts-client.js';
import * as demo from './demo.js';

let cachedStatus = {
  ollama: false,
  stt: false,
  tts: false,
  checkedAt: 0,
};

export async function refreshServiceStatus(force = false) {
  const now = Date.now();
  if (!force && now - cachedStatus.checkedAt < 15_000) {
    return cachedStatus;
  }

  if (isDemoModeForced()) {
    cachedStatus = {
      ollama: true,
      stt: true,
      tts: true,
      checkedAt: now,
    };
    return cachedStatus;
  }

  const [llmOk, sttOk, ttsOk] = await Promise.all([
    llm.isAvailable(),
    sttClient.isAvailable(),
    ttsClient.isAvailable(),
  ]);

  cachedStatus = {
    ollama: llmOk,
    stt: sttOk,
    tts: ttsOk,
    checkedAt: now,
  };
  return cachedStatus;
}

export function isDemoModeForced() {
  if (config.demoMode === 'on') return true;
  if (config.demoMode === 'off') return false;
  try {
    const db = getDb();
    const prefs = db.prepare('SELECT demo_mode FROM user_preferences WHERE id = ?').get('default');
    return Boolean(prefs?.demo_mode);
  } catch {
    return false;
  }
}

export async function shouldUseDemoForLLM() {
  if (isDemoModeForced()) return true;
  const status = await refreshServiceStatus();
  return !status.ollama;
}

export async function shouldUseDemoForSTT() {
  if (isDemoModeForced()) return true;
  const status = await refreshServiceStatus();
  return !status.stt;
}

/**
 * Call LLM chatJSON with 1 automatic correction retry if invalid JSON is returned.
 */
export async function callLLMWithRetry(messages, options = {}) {
  const first = await llm.chatJSON(messages, options);
  if (first.success) return first;

  // Retry once if the model returned invalid JSON or empty content
  if (first.raw || (first.error && (first.error.includes('JSON') || first.error.includes('empty')))) {
    const retryMessages = [
      ...messages,
      ...(first.raw ? [{ role: 'assistant', content: first.raw }] : []),
      {
        role: 'user',
        content: 'Your previous response was not valid JSON. Output ONLY a single valid JSON object matching the schema, with no extra text or markdown.',
      },
    ];
    return llm.chatJSON(retryMessages, options);
  }

  return first;
}

export { callLLMWithRetry as callOllamaWithRetry };

/**
 * Pause briefly when serving deterministic responses so loading states feel natural.
 */
export function simulateAiDelay(ms = 2500) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export { demo, sttClient, ttsClient };
