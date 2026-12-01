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
  details: null,
  checkedAt: 0,
};

export async function refreshServiceStatus(force = false) {
  const now = Date.now();
  if (!force && now - cachedStatus.checkedAt < 15_000 && cachedStatus.details) {
    return cachedStatus;
  }

  const llmInfo = llm.getActiveProviderInfo();
  const [llmOk, sttStatus, ttsStatus] = await Promise.all([
    llm.isAvailable(),
    sttClient.getStatus(),
    ttsClient.getStatus(),
  ]);

  const demoForced = isDemoModeForced();

  cachedStatus = {
    ollama: llmOk,
    stt: sttStatus.available,
    tts: ttsStatus.available,
    details: {
      llm: {
        available: llmOk,
        provider: llmInfo.provider,
        model: llmInfo.model,
        mode: demoForced || !llmOk ? 'demo' : (llmInfo.provider === 'groq' ? 'external' : 'local'),
      },
      stt: {
        available: sttStatus.available,
        provider: sttStatus.provider,
        model: sttStatus.model,
        mode: demoForced || !sttStatus.available ? 'demo' : (sttStatus.provider === 'groq' ? 'external' : 'local'),
      },
      tts: {
        available: ttsStatus.available,
        provider: ttsStatus.provider,
        model: ttsStatus.model || (ttsStatus.available ? ttsStatus.provider : 'browser-speech'),
        mode: !ttsStatus.available ? 'browser-fallback' : (ttsStatus.provider === 'edge' || ttsStatus.provider === 'auto' ? 'external' : 'local'),
      },
    },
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

function validateWithZod(result, zodSchema) {
  if (!result.success || !zodSchema) return result;
  const check = zodSchema.safeParse(result.parsed);
  if (check.success) {
    return { ...result, parsed: check.data };
  }
  const issues = check.error.issues.map((i) => `${i.path.join('.') || 'root'}: ${i.message}`).join('; ');
  return {
    success: false,
    error: `JSON schema validation failed: ${issues}`,
    raw: result.content,
  };
}

/**
 * Call LLM chatJSON with 1 automatic correction retry if invalid JSON or schema mismatch is returned.
 */
export async function callLLMWithRetry(messages, options = {}) {
  const { zodSchema, ...llmOptions } = options;
  const firstRaw = await llm.chatJSON(messages, llmOptions);
  const first = validateWithZod(firstRaw, zodSchema);
  if (first.success) return first;

  // Retry once if the model returned invalid JSON, empty content, or schema mismatch
  if (first.raw || (first.error && (first.error.includes('JSON') || first.error.includes('empty') || first.error.includes('schema')))) {
    const retryMessages = [
      ...messages,
      ...(first.raw ? [{ role: 'assistant', content: first.raw }] : []),
      {
        role: 'user',
        content: `Your previous response was invalid (${first.error}). Output ONLY a single valid JSON object matching the exact schema, with no extra text or markdown.`,
      },
    ];
    const retryRaw = await llm.chatJSON(retryMessages, llmOptions);
    return validateWithZod(retryRaw, zodSchema);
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
