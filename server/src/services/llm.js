import config from '../utils/config.js';
import { generateContent, getCandidateText } from './gemini.js';
import { availableTarget, requestWithKeys } from './hosted-keys.js';

function textTargets(model) {
  const primary = { provider: config.llm.primaryProvider, model: model || config[config.llm.primaryProvider].model };
  const fallback = primary.provider === 'gemini' ? 'groq' : 'gemini';
  return [primary, { provider: fallback, model: config[fallback].model }];
}

export function getActiveProviderInfo() {
  const targets = textTargets();
  return availableTarget(...targets) || targets[0];
}

export async function isAvailable() {
  return Boolean(availableTarget(...textTargets()));
}

function complete({ provider, model }, key, messages, { jsonMode, responseSchema, temperature = 0.2 }) {
  if (provider === 'gemini') {
    const instructions = messages.filter(m => m.role === 'system').map(m => ({ text: m.content }));
    return generateContent(key, model, {
      contents: messages.filter(m => m.role !== 'system').map(m => ({
        role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }],
      })),
      generationConfig: {
        temperature,
        ...(jsonMode && { responseMimeType: 'application/json' }),
        ...(responseSchema && { responseSchema }),
      },
      ...(instructions.length && { systemInstruction: { parts: instructions } }),
    });
  }

  return fetch(`${config.groq.url}/chat/completions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messages, model, temperature,
      ...(jsonMode && { response_format: { type: 'json_object' } }),
    }),
    redirect: 'error',
    signal: AbortSignal.timeout(config.groq.timeoutMs),
  });
}

export async function chat(messages, options = {}) {
  const [primary, fallback] = textTargets(options.model);
  const result = await requestWithKeys(primary, fallback, (target, key) => complete(target, key, messages, options));
  if (!result.success) return result;

  const { payload, provider, model } = result;
  const choice = payload?.choices?.[0];
  const candidate = payload?.candidates?.[0];
  if (payload?.promptFeedback?.blockReason || choice?.finish_reason === 'content_filter' ||
      (candidate?.finishReason && !['STOP', 'MAX_TOKENS'].includes(candidate.finishReason))) {
    const reason = payload?.promptFeedback?.blockReason || choice?.finish_reason || candidate?.finishReason;
    return { success: false, error: `${provider} declined the request (${reason}).` };
  }
  const content = provider === 'groq' ? choice?.message?.content : getCandidateText(candidate);
  if (typeof content !== 'string' || !content.trim()) return { success: false, error: 'Model returned empty content.' };
  return { success: true, content, provider, model };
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
