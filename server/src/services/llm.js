import fetch from 'node-fetch';
import { ChatGroq } from '@langchain/groq';
import { ChatOllama } from '@langchain/ollama';
import { AIMessage, HumanMessage, SystemMessage } from '@langchain/core/messages';
import config from '../utils/config.js';

/**
 * Return metadata about the currently configured LLM provider.
 * @returns {{ provider: 'groq' | 'local', model: string }}
 */
export function getActiveProviderInfo() {
  const provider = config.llm.provider === 'groq' ? 'groq' : 'local';
  const model = provider === 'groq' ? config.groq.model : config.ollama.model;
  return { provider, model };
}

/**
 * Create a LangChain BaseChatModel for the configured provider ('groq' or 'local').
 * @param {object} [options]
 * @param {boolean} [options.jsonMode]
 * @param {string} [options.model]
 * @param {number} [options.temperature]
 */
export function getChatModel({ jsonMode = false, model, temperature = 0.2 } = {}) {
  const { provider } = getActiveProviderInfo();

  if (provider === 'groq') {
    return new ChatGroq({
      apiKey: config.groq.apiKey,
      model: model || config.groq.model,
      temperature,
      ...(jsonMode ? { modelKwargs: { response_format: { type: 'json_object' } } } : {}),
    });
  }

  return new ChatOllama({
    baseUrl: config.ollama.url,
    model: model || config.ollama.model,
    temperature,
    ...(jsonMode ? { format: 'json' } : {}),
  });
}

function toLangChainMessages(messages) {
  return messages.map((m) => {
    if (m.role === 'system') return new SystemMessage(m.content);
    if (m.role === 'assistant') return new AIMessage(m.content);
    return new HumanMessage(m.content);
  });
}

function extractTextContent(response) {
  const raw = response?.content;
  if (typeof raw === 'string') return raw;
  if (Array.isArray(raw)) {
    return raw
      .map((part) => (typeof part === 'string' ? part : part?.text || ''))
      .join('');
  }
  return '';
}

function parseJsonWithFallback(text) {
  try {
    return { parsed: JSON.parse(text), raw: text };
  } catch {
    const match = text.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (match) {
      const inner = match[1].trim();
      return { parsed: JSON.parse(inner), raw: inner };
    }
    throw new Error('Model did not return valid JSON');
  }
}

/**
 * Send a chat completion request via LangChain (Groq or local Ollama).
 * @param {Array<{role:string,content:string}>} messages
 * @param {object} [options]
 * @returns {Promise<{success:boolean, content?:string, error?:string}>}
 */
export async function chat(messages, options = {}) {
  const { provider } = getActiveProviderInfo();
  const timeoutMs = provider === 'groq' ? config.groq.timeoutMs : config.ollama.timeoutMs;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const model = getChatModel({
      jsonMode: Boolean(options.jsonMode),
      model: options.model,
      temperature: options.temperature ?? 0.2,
    });
    const lcMessages = toLangChainMessages(messages);
    const response = await model.invoke(lcMessages, { signal: controller.signal });
    const content = extractTextContent(response);

    if (!content.trim()) {
      return { success: false, error: 'Model returned empty content. Retry may help.' };
    }

    return { success: true, content };
  } catch (err) {
    if (err.name === 'AbortError') {
      return { success: false, error: `${provider === 'groq' ? 'Groq' : 'Ollama'} request timed out` };
    }
    return { success: false, error: err.message };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Chat with JSON format enforcement (and optional Zod schema validation via LangChain).
 * @param {Array<{role:string,content:string}>} messages
 * @param {object} [options]
 */
export async function chatJSON(messages, options = {}) {
  const jsonInstruction = 'You MUST respond with valid JSON only. No markdown, no code fences.';
  const patchedMessages = messages.map((m, i) => {
    if (i === 0 && m.role === 'system') {
      return { ...m, content: `${jsonInstruction}\n\n${m.content}` };
    }
    return m;
  });

  if (!patchedMessages.length || patchedMessages[0].role !== 'system') {
    patchedMessages.unshift({ role: 'system', content: jsonInstruction });
  }

  // Optional Zod structured output path
  if (options.schema) {
    const { provider } = getActiveProviderInfo();
    const timeoutMs = provider === 'groq' ? config.groq.timeoutMs : config.ollama.timeoutMs;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const model = getChatModel({
        jsonMode: true,
        model: options.model,
        temperature: options.temperature ?? 0.2,
      }).withStructuredOutput(options.schema);

      const parsed = await model.invoke(toLangChainMessages(patchedMessages), {
        signal: controller.signal,
      });
      return { success: true, content: JSON.stringify(parsed), parsed };
    } catch (err) {
      return { success: false, error: err.message };
    } finally {
      clearTimeout(timer);
    }
  }

  const result = await chat(patchedMessages, { ...options, jsonMode: true });
  if (!result.success) return result;

  try {
    const { parsed, raw } = parseJsonWithFallback(result.content);
    return { success: true, content: raw, parsed };
  } catch {
    return { success: false, error: 'Model did not return valid JSON', raw: result.content };
  }
}

/**
 * Check whether the configured LLM provider (Groq or local Ollama) is available.
 */
export async function isAvailable() {
  const { provider, model } = getActiveProviderInfo();

  if (provider === 'groq') {
    return Boolean(config.groq.apiKey && config.groq.apiKey.trim());
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`${config.ollama.url}/api/tags`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return false;
    const data = await res.json();
    const models = (data.models || []).map((m) => m.name);
    const base = model.split(':')[0];
    return models.some((m) => m === model || m.startsWith(base));
  } catch {
    return false;
  }
}
