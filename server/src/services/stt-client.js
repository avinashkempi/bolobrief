import { readFileSync } from 'fs';
import { basename } from 'path';
import config from '../utils/config.js';

const { url: BASE, timeoutMs: TIMEOUT } = config.stt;

/**
 * Send an audio file to SraVaani STT service for transcription.
 * Uses Node's native fetch + FormData + Blob (Node 20+).
 * @param {string} filePath — absolute path to the audio file
 * @param {string} [language='auto'] — language hint
 * @returns {Promise<{success:boolean, text?:string, language?:string, confidence?:number, error?:string}>}
 */
export async function transcribe(filePath, language = 'auto') {
  try {
    const fileBuffer = readFileSync(filePath);
    const fileName = basename(filePath);

    const fd = new FormData();
    const blob = new Blob([fileBuffer]);
    fd.append('file', blob, fileName);
    fd.append('language', language);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT);

    const res = await fetch(`${BASE}/transcribe`, {
      method: 'POST',
      body: fd,
      signal: controller.signal,
    });

    clearTimeout(timer);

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
  }
}

/**
 * Check if the STT service is reachable.
 */
export async function isAvailable() {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`${BASE}/health`, { signal: controller.signal });
    clearTimeout(timer);
    return res.ok;
  } catch {
    return false;
  }
}
