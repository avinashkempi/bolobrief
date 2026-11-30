import fetch from 'node-fetch';
import config from '../utils/config.js';

const { url: BASE, model: MODEL, timeoutMs: TIMEOUT } = config.ollama;

/**
 * Send a chat completion request to Ollama.
 * @param {Array<{role:string,content:string}>} messages
 * @param {object} [options]
 * @returns {Promise<{success:boolean, content?:string, thinking?:string, error?:string}>}
 */
export async function chat(messages, options = {}) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT);

    const body = {
      model: options.model || MODEL,
      messages,
      stream: false,
      ...options.extra,
    };

    const res = await fetch(`${BASE}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    clearTimeout(timer);

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return { success: false, error: `Ollama returned ${res.status}: ${text}` };
    }

    const data = await res.json();
    const content = data?.message?.content || '';
    const thinking = data?.message?.thinking || '';

    // If content is empty but thinking is present — the model only "thought"
    if (!content.trim() && thinking.trim()) {
      return { success: false, error: 'Model returned only thinking with no content. Retry may help.' };
    }

    return { success: true, content, thinking };
  } catch (err) {
    if (err.name === 'AbortError') {
      return { success: false, error: 'Ollama request timed out' };
    }
    return { success: false, error: err.message };
  }
}

/**
 * Chat with JSON format enforcement.
 */
export async function chatJSON(messages, options = {}) {
  // Prepend a JSON-only instruction to system prompt
  const jsonInstruction = 'You MUST respond with valid JSON only. No markdown, no code fences.';
  const patchedMessages = messages.map((m, i) => {
    if (i === 0 && m.role === 'system') {
      return { ...m, content: `${jsonInstruction}\n\n${m.content}` };
    }
    return m;
  });

  // If no system message, add one
  if (!patchedMessages.length || patchedMessages[0].role !== 'system') {
    patchedMessages.unshift({ role: 'system', content: jsonInstruction });
  }

  const result = await chat(patchedMessages, {
    ...options,
    extra: { ...(options.extra || {}), format: 'json' },
  });

  if (!result.success) return result;

  // Validate JSON
  try {
    const parsed = JSON.parse(result.content);
    return { success: true, content: result.content, parsed, thinking: result.thinking };
  } catch {
    // Try to extract JSON from markdown fences
    const match = result.content.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (match) {
      try {
        const parsed = JSON.parse(match[1].trim());
        return { success: true, content: match[1].trim(), parsed, thinking: result.thinking };
      } catch {
        // fall through
      }
    }
    return { success: false, error: 'Model did not return valid JSON', raw: result.content };
  }
}

/**
 * Check whether Ollama is reachable and the model is available.
 */
export async function isAvailable() {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`${BASE}/api/tags`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return false;
    const data = await res.json();
    const models = (data.models || []).map((m) => m.name);
    // Accept if the configured model (or its base name) is present
    const base = MODEL.split(':')[0];
    return models.some((m) => m === MODEL || m.startsWith(base));
  } catch {
    return false;
  }
}
