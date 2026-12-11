import config from '../utils/config.js';

// Credentials and cooldowns stay inside this process. A restart reloads the pool.
const disabledKeys = new Map([['groq', new Set()], ['gemini', new Set()]]);
const retryAfter = new Map();
const providerOrder = ['groq', 'gemini'];

function eligibleKeys(provider) {
  if (Date.now() < (retryAfter.get(provider) || 0)) return [];
  return config[provider].keys.filter(key => !disabledKeys.get(provider).has(key));
}

export function getActiveProviderInfo() {
  const provider = providerOrder.find(name => eligibleKeys(name).length)
    || providerOrder.find(name => config[name].keys.length) || providerOrder[0];
  return { provider, model: config[provider].model };
}

export async function isAvailable() {
  return providerOrder.some(provider => eligibleKeys(provider).length);
}

function pauseProvider(provider, duration) {
  retryAfter.set(provider, Math.max(retryAfter.get(provider) || 0, Date.now() + duration));
}

function cooldownMs(header) {
  if (header && /^\d+(\.\d+)?$/.test(header.trim())) return Math.max(1000, Number(header) * 1000);
  const until = Date.parse(header);
  return Number.isFinite(until) ? Math.max(1000, until - Date.now()) : 60_000;
}

async function complete(provider, key, messages, { jsonMode, model, temperature = 0.2 }) {
  const settings = config[provider];
  const modelName = model || settings.model;
  let url;
  let headers;
  let body;
  if (provider === 'groq') {
    url = `${settings.url}/chat/completions`;
    headers = { Authorization: `Bearer ${key}` };
    body = { messages, model: modelName, temperature };
    if (jsonMode) body.response_format = { type: 'json_object' };
  } else {
    url = `${settings.url}/models/${encodeURIComponent(modelName)}:generateContent`;
    headers = { 'x-goog-api-key': key };
    const instructions = messages.filter(m => m.role === 'system').map(m => ({ text: m.content }));
    body = {
      contents: messages.filter(m => m.role !== 'system').map(m => ({
        role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }],
      })),
      generationConfig: { temperature, ...(jsonMode && { responseMimeType: 'application/json' }) },
      ...(instructions.length && { systemInstruction: { parts: instructions } }),
    };
  }
  return fetch(url, {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(settings.timeoutMs),
  });
}

function rejectedKey(provider, status, error) {
  if (status === 401) return true;
  if (provider === 'groq') return status === 403 && ['invalid_api_key', 'api_key_revoked'].includes(error?.code);
  // Gemini can report an expired/invalid key as INVALID_ARGUMENT (400).
  return [400, 403].includes(status) && (error?.details?.some?.(detail =>
    ['API_KEY_INVALID', 'API_KEY_EXPIRED', 'API_KEY_SERVICE_BLOCKED'].includes(detail.reason))
    || /API key (?:not valid|expired|has expired|was reported as leaked)/i.test(error?.message || ''));
}

export async function chat(messages, options = {}) {
  let error = 'No hosted LLM credential is available.';
  for (const provider of providerOrder) {
    for (const key of eligibleKeys(provider)) {
      let response;
      let payload;
      try {
        response = await complete(provider, key, messages, options);
        const text = await response.text();
        try {
          payload = JSON.parse(text);
        } catch {
          payload = null;
        }
      } catch {
        error = `${provider} request failed or timed out.`;
        pauseProvider(provider, 15_000);
        break;
      }
      if (response.ok) {
        const choice = payload?.choices?.[0];
        const candidate = payload?.candidates?.[0];
        if (payload?.promptFeedback?.blockReason || choice?.finish_reason === 'content_filter' ||
            (candidate?.finishReason && !['STOP', 'MAX_TOKENS'].includes(candidate.finishReason))) {
          return { success: false, error: `${provider} declined the request.` };
        }
        const content = provider === 'groq' ? choice?.message?.content
          : candidate?.content?.parts?.filter(part => !part.thought).map(part => part.text || '').join('');
        if (typeof content !== 'string' || !content.trim()) return { success: false, error: 'Model returned empty content.' };
        return { success: true, content, provider, model: options.model || config[provider].model };
      }
      error = `${provider} returned HTTP ${response.status}.`;
      if (rejectedKey(provider, response.status, payload?.error)) {
        disabledKeys.get(provider).add(key);
        continue;
      }
      if (response.status === 404 && (payload?.error?.code === 'model_not_found' || payload?.error?.code === 'model_decommissioned')) {
        pauseProvider(provider, 60_000);
        break;
      }
      if (response.status === 429 || response.status >= 500 || response.status === 408) {
        pauseProvider(provider, cooldownMs(response.headers.get('retry-after')));
        break;
      }
      // A malformed or rejected prompt cannot be fixed by rotating credentials.
      return { success: false, error };
    }
  }
  return { success: false, error };
}

export async function chatJSON(messages, options = {}) {
  const instruction = 'You MUST respond with valid JSON only. No markdown, no code fences.';
  const prompted = [...messages];
  if (prompted[0]?.role === 'system') {
    prompted[0] = { ...prompted[0], content: `${instruction}\n\n${prompted[0].content}` };
  } else {
    prompted.unshift({ role: 'system', content: instruction });
  }
  const result = await chat(prompted, { ...options, jsonMode: true });
  if (!result.success) return result;
  const fenced = result.content.match(/^`{3}(?:json)?\s*([\s\S]*?)`{3}$/i);
  const content = fenced ? fenced[1].trim() : result.content;
  try {
    const parsed = JSON.parse(content);
    return { ...result, content, parsed: options.schema ? options.schema.parse(parsed) : parsed };
  } catch {
    return { success: false, error: 'Model did not return valid JSON matching the requested schema.', raw: content };
  }
}
