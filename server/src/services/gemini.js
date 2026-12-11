import config from '../utils/config.js';

export function generateContent(key, model, body) {
  return fetch(`${config.gemini.url}/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(config.gemini.timeoutMs),
  });
}

export function getCandidateText(candidate) {
  return candidate?.content?.parts?.filter(part => !part.thought).map(part => part.text || '').join('');
}
