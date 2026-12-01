import config from '../utils/config.js';

const { url: BASE, timeoutMs: TIMEOUT } = config.tts;

/**
 * Synthesise speech from text via DhVaani TTS.
 * @param {string} text
 * @param {string} [language='en-IN']
 * @param {object} [options={}]
 * @returns {Promise<{success:boolean, audio?:Buffer, contentType?:string, error?:string}>}
 */
export async function synthesize(text, language = 'en-IN', options = {}) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT);

    const body = { text, language };
    if (options.referenceAudio) body.reference_audio = options.referenceAudio;
    if (options.referenceText) body.reference_text = options.referenceText;

    const res = await fetch(`${BASE}/synthesize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    clearTimeout(timer);

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return { success: false, error: `TTS service returned ${res.status}: ${errText}` };
    }

    const contentType = res.headers.get('content-type') || 'audio/wav';
    const arrayBuf = await res.arrayBuffer();
    const audio = Buffer.from(arrayBuf);

    return { success: true, audio, contentType };
  } catch (err) {
    if (err.name === 'AbortError') {
      return { success: false, error: 'TTS request timed out' };
    }
    return { success: false, error: err.message };
  }
}

/**
 * Check if the TTS service is reachable and return its reported backend/model info.
 * @returns {Promise<{available:boolean, provider:string, model?:string}>}
 */
export async function getStatus() {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`${BASE}/health`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) {
      return { available: false, provider: 'unavailable' };
    }
    const data = await res.json().catch(() => ({}));
    return {
      available: true,
      provider: data.backend || 'auto',
      model: data.model_name || undefined,
    };
  } catch {
    return { available: false, provider: 'unavailable' };
  }
}

/**
 * Check if the TTS service is reachable.
 */
export async function isAvailable() {
  const status = await getStatus();
  return status.available;
}
