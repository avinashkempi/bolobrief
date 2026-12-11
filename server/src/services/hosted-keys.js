import config from '../utils/config.js';

// Rejected credentials stay disabled until restart. Quota cooldowns are per model and key.
const rejected = { gemini: new Set(), groq: new Set() };
const cooldowns = new Map();

function usableKeys({ provider }) {
  return config[provider].keys.filter(key => !rejected[provider].has(key));
}

function modelCooldowns({ provider, model }) {
  const scope = JSON.stringify([provider, model]);
  if (!cooldowns.has(scope)) cooldowns.set(scope, new Map());
  return cooldowns.get(scope);
}

function isCoolingDown(target, key) {
  return (modelCooldowns(target).get(key) || 0) > Date.now();
}

function quotaExhausted(target) {
  const keys = usableKeys(target);
  return keys.length > 0 && keys.every(key => isCoolingDown(target, key));
}

export function availableTarget(primary, fallback) {
  const target = quotaExhausted(primary) ? fallback : primary;
  return usableKeys(target).some(key => !isCoolingDown(target, key)) ? target : null;
}

function cooldownMs(response, error) {
  const header = response.headers.get('retry-after');
  if (header && /^\d+(\.\d+)?$/.test(header.trim())) return Math.max(1000, Number(header) * 1000);
  const until = Date.parse(header);
  if (Number.isFinite(until)) return Math.max(1000, until - Date.now());
  const delay = error?.details?.find?.(detail => detail['@type'] === 'type.googleapis.com/google.rpc.RetryInfo')?.retryDelay;
  if (typeof delay === 'string' && /^\d+(\.\d+)?s$/.test(delay)) return Math.max(1000, parseFloat(delay) * 1000);
  return 60_000;
}

const GEMINI_REJECTED_REASONS = new Set([
  'API_KEY_INVALID',
  'API_KEY_EXPIRED',
  'API_KEY_SERVICE_BLOCKED',
  'API_KEY_HTTP_REFERRER_BLOCKED',
  'API_KEY_IP_ADDRESS_BLOCKED',
  'API_KEY_ANDROID_APP_BLOCKED',
  'API_KEY_IOS_APP_BLOCKED',
]);

function formatProviderError(provider, status, error) {
  const reason = error?.details?.find?.(detail => detail?.reason)?.reason;
  const detail = [reason, error?.message].filter(Boolean).join(' — ');
  return detail ? `${provider} returned HTTP ${status}: ${detail}` : `${provider} returned HTTP ${status}.`;
}

function rejectedKey(provider, status, error) {
  if (status === 401) return true;
  if (provider === 'groq') return status === 403 && ['invalid_api_key', 'api_key_revoked'].includes(error?.code);
  return [400, 403].includes(status) && (error?.details?.some?.(detail =>
    GEMINI_REJECTED_REASONS.has(detail.reason))
    || /API key (?:not valid|expired|has expired|was reported as leaked)|API_KEY_/i.test(error?.message || ''));
}

export async function requestWithKeys(primary, fallback, request) {
  let error = 'No hosted credential is available.';
  for (const target of [primary, fallback]) {
    if (target === fallback && !quotaExhausted(primary)) break;
    const { provider } = target;
    for (const key of usableKeys(target)) {
      if (rejected[provider].has(key) || isCoolingDown(target, key)) continue;
      let response;
      let payload;
      try {
        response = await request(target, key);
        const body = await response.text();
        try {
          payload = JSON.parse(body);
        } catch {
          payload = null;
        }
      } catch (err) {
        const cause = err?.cause?.code || err?.message || 'request failed';
        error = `${provider} request failed (${cause}).`;
        console.warn(`[hosted-keys] ${error}`);
        continue;
      }
      if (response.ok) return { success: true, payload, ...target };

      error = formatProviderError(provider, response.status, payload?.error);
      if (rejectedKey(provider, response.status, payload?.error)) {
        rejected[provider].add(key);
        console.warn(`[hosted-keys] Disabling rejected ${provider} key: ${error}`);
        continue;
      }
      if (response.status === 429 ||
          (provider === 'groq' && response.status === 400 && payload?.error?.code === 'blocked_api_access')) {
        const limits = modelCooldowns(target);
        limits.set(key, Math.max(limits.get(key) || 0, Date.now() + cooldownMs(response, payload?.error)));
        continue;
      }
      return { success: false, error };
    }
    if (quotaExhausted(target)) error = `${provider} API quota is exhausted.`;
  }
  return { success: false, error };
}
