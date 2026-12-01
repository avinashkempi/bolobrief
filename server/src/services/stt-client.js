import { readFileSync } from 'fs';
import { basename } from 'path';
import config from '../utils/config.js';

/**
 * Return metadata about the currently configured STT provider.
 * @returns {{ provider: 'groq' | 'local', model: string }}
 */
export function getActiveSttInfo() {
  const provider = config.stt.provider === 'groq' ? 'groq' : 'local';
  const model = provider === 'groq' ? config.groq.sttModel : 'SraVaani 1.0';
  return { provider, model };
}

function toWhisperLanguage(language) {
  if (!language || language === 'auto') return null;
  // Groq Whisper expects ISO-639-1 (e.g. 'en', 'hi', 'kn', 'ta', 'te', 'mr')
  return language.split('-')[0].toLowerCase();
}

async function transcribeWithGroq(filePath, language) {
  const fileBuffer = readFileSync(filePath);
  const fileName = basename(filePath);

  const fd = new FormData();
  fd.append('file', new Blob([fileBuffer]), fileName);
  fd.append('model', config.groq.sttModel);
  fd.append('response_format', 'verbose_json');

  const lang = toWhisperLanguage(language);
  if (lang) fd.append('language', lang);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.groq.timeoutMs);

  try {
    const res = await fetch(`${config.groq.url}/audio/transcriptions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.groq.apiKey}` },
      body: fd,
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return { success: false, error: `Groq STT returned ${res.status}: ${errText}` };
    }

    const data = await res.json();
    return {
      success: true,
      text: data.text || '',
      language: data.language || language,
      confidence: null,
    };
  } catch (err) {
    if (err.name === 'AbortError') {
      return { success: false, error: 'Groq STT request timed out' };
    }
    return { success: false, error: err.message };
  } finally {
    clearTimeout(timer);
  }
}

async function transcribeWithLocal(filePath, language) {
  const fileBuffer = readFileSync(filePath);
  const fileName = basename(filePath);

  const fd = new FormData();
  fd.append('file', new Blob([fileBuffer]), fileName);
  fd.append('language', language);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.stt.timeoutMs);

  try {
    const res = await fetch(`${config.stt.url}/transcribe`, {
      method: 'POST',
      body: fd,
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return { success: false, error: `STT service returned ${res.status}: ${errText}` };
    }

    const data = await res.json();
    return {
      success: true,
      text: data.text || data.transcript || '',
      language: data.language || language,
      confidence: data.confidence ?? null,
    };
  } catch (err) {
    if (err.name === 'AbortError') {
      return { success: false, error: 'STT request timed out' };
    }
    return { success: false, error: err.message };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Transcribe an audio file via the configured STT provider ('groq' Whisper or 'local' SraVaani).
 * @param {string} filePath — absolute path to the audio file
 * @param {string} [language='auto'] — language hint
 * @returns {Promise<{success:boolean, text?:string, language?:string, confidence?:number, error?:string}>}
 */
export async function transcribe(filePath, language = 'auto') {
  const { provider } = getActiveSttInfo();
  if (provider === 'groq') {
    return transcribeWithGroq(filePath, language);
  }
  return transcribeWithLocal(filePath, language);
}

/**
 * Check if the configured STT provider is available.
 */
export async function isAvailable() {
  const { provider } = getActiveSttInfo();
  if (provider === 'groq') {
    return Boolean(config.groq.apiKey && config.groq.apiKey.trim());
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`${config.stt.url}/health`, { signal: controller.signal });
    clearTimeout(timer);
    return res.ok;
  } catch {
    return false;
  }
}
