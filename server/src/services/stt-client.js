import { readFileSync } from 'fs';
import { basename } from 'path';
import config from '../utils/config.js';

/**
 * Return metadata about the currently configured STT provider.
 * @returns {{ provider: 'groq' | 'local', model: string }}
 */
export function getActiveSttInfo() {
  const provider = config.stt.provider === 'groq' ? 'groq' : 'local';
  const model = provider === 'groq' ? config.groq.sttModel : 'faster-whisper / SraVaani';
  return { provider, model };
}

const LANGUAGE_NAME_TO_CODE = {
  english: 'en',
  kannada: 'kn',
  hindi: 'hi',
  tamil: 'ta',
  telugu: 'te',
  marathi: 'mr',
  bengali: 'bn',
  gujarati: 'gu',
  malayalam: 'ml',
  punjabi: 'pa',
  urdu: 'ur',
  assamese: 'as',
  nepali: 'ne',
  sanskrit: 'sa',
  sindhi: 'sd',
};

const CODE_TO_APP_LOCALE = {
  en: 'en-IN',
  kn: 'kn-IN',
  hi: 'hi-IN',
  ta: 'ta-IN',
  te: 'te-IN',
  mr: 'mr-IN',
};

// Groq Whisper supported ISO-639-1/2 language codes
const GROQ_SUPPORTED_LANGUAGES = new Set([
  'ka', 'lb', 'tt', 'haw', 'jv', 'ms', 'is', 'sq', 'sw', 'yo', 'sa', 'ln',
  'ru', 'uk', 'mi', 'te', 'su', 'en', 'bs', 'as', 'ja', 'lt', 'fa', 'sl',
  'mr', 'pa', 'ar', 'sv', 'gl', 'so', 'tg', 'tl', 'de', 'id', 'no', 'kn',
  'kk', 'mt', 'my', 'es', 'it', 'vi', 'da', 'ur', 'sr', 'eu', 'km', 'fr',
  'pt', 'hi', 'el', 'az', 'be', 'am', 'fo', 'bg', 'bn', 'gu', 'bo', 'yue',
  'ko', 'hu', 'sn', 'pl', 'ca', 'la', 'lv', 'tr', 'sk', 'mk', 'hy', 'mg',
  'ba', 'fi', 'ml', 'br', 'af', 'ht', 'ps', 'tk', 'ha', 'nl', 'th', 'cy',
  'et', 'ne', 'si', 'sd', 'yi', 'zh', 'cs', 'ro', 'hr', 'mn', 'lo', 'uz',
  'nn', 'he', 'ta', 'oc',
]);

export function toWhisperLanguage(language) {
  if (!language || language === 'auto') return null;
  const raw = String(language).trim().toLowerCase();
  if (!raw || raw === 'auto') return null;

  const base = raw.split(/[-_]/)[0];
  const code = LANGUAGE_NAME_TO_CODE[raw] || LANGUAGE_NAME_TO_CODE[base] || base;
  return GROQ_SUPPORTED_LANGUAGES.has(code) ? code : null;
}

export function normalizeDetectedLanguage(detected, requestedLanguage) {
  const detectedCode = toWhisperLanguage(detected);
  if (!detectedCode) return requestedLanguage;

  const requestedCode = toWhisperLanguage(requestedLanguage);
  if (requestedCode && detectedCode === requestedCode) {
    return requestedLanguage;
  }

  return CODE_TO_APP_LOCALE[detectedCode] || detectedCode;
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
      language: normalizeDetectedLanguage(data.language, language),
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
 * Check if the configured STT provider is available and return active backend/model details.
 * @returns {Promise<{available:boolean, provider:'groq'|'local', model:string}>}
 */
export async function getStatus() {
  const { provider, model } = getActiveSttInfo();
  if (provider === 'groq') {
    const available = Boolean(config.groq.apiKey && config.groq.apiKey.trim());
    return { available, provider: 'groq', model };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`${config.stt.url}/health`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) {
      return { available: false, provider: 'local', model };
    }
    const data = await res.json().catch(() => ({}));
    return {
      available: true,
      provider: data.backend || 'local',
      model: data.model_name || model,
    };
  } catch {
    return { available: false, provider: 'local', model };
  }
}

/**
 * Check if the configured STT provider is available.
 */
export async function isAvailable() {
  const status = await getStatus();
  return status.available;
}
