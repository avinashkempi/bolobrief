/**
 * Utilities for detecting and selecting browser Web Speech API voices,
 * with first-class support for Indian language locales.
 */

const INDIAN_LOCALE_FALLBACKS = {
  'en-IN': ['en-IN', 'en-GB', 'en'],
  'kn-IN': ['kn-IN', 'kn'],
  'hi-IN': ['hi-IN', 'hi'],
  'ta-IN': ['ta-IN', 'ta'],
  'te-IN': ['te-IN', 'te'],
  'mr-IN': ['mr-IN', 'mr'],
  'bn-IN': ['bn-IN', 'bn'],
  'gu-IN': ['gu-IN', 'gu'],
  'ml-IN': ['ml-IN', 'ml'],
  'pa-IN': ['pa-IN', 'pa'],
}

/**
 * Return all currently loaded browser SpeechSynthesis voices.
 * @returns {SpeechSynthesisVoice[]}
 */
export function getBrowserVoices() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return []
  }
  return window.speechSynthesis.getVoices() || []
}

/**
 * Wait briefly for browser voices to populate (Chrome/Edge load them asynchronously).
 * @param {number} [timeoutMs=600]
 * @returns {Promise<SpeechSynthesisVoice[]>}
 */
export function waitForBrowserVoices(timeoutMs = 600) {
  const existing = getBrowserVoices()
  if (existing.length > 0 || typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return Promise.resolve(existing)
  }

  return new Promise((resolve) => {
    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      window.speechSynthesis.removeEventListener?.('voiceschanged', finish)
      resolve(getBrowserVoices())
    }

    window.speechSynthesis.addEventListener?.('voiceschanged', finish)
    setTimeout(finish, timeoutMs)
  })
}

/**
 * Find the best matching browser SpeechSynthesisVoice for a requested language.
 * Prioritizes exact Indian locale matches (e.g., kn-IN, hi-IN, en-IN) before
 * falling back to base language prefix matches (e.g., kn, hi).
 *
 * @param {string} [language='en-IN']
 * @param {SpeechSynthesisVoice[]} [voices]
 * @returns {SpeechSynthesisVoice | null}
 */
export function findBrowserVoice(language = 'en-IN', voices = getBrowserVoices()) {
  if (!voices.length) return null

  const normalized = !language || language === 'auto' ? 'en-IN' : language
  const base = normalized.split(/[-_]/)[0].toLowerCase()
  const candidates = INDIAN_LOCALE_FALLBACKS[normalized] || [normalized, base]

  for (const target of candidates) {
    const targetLower = target.toLowerCase()
    const exact = voices.find((v) => v.lang?.toLowerCase() === targetLower)
    if (exact) return exact
  }

  const prefixMatch = voices.find((v) => v.lang?.toLowerCase().startsWith(`${base}-`) || v.lang?.toLowerCase() === base)
  return prefixMatch || null
}

/**
 * Check if the browser natively supports speech synthesis for the given language.
 * @param {string} [language='en-IN']
 * @returns {boolean}
 */
export function hasBrowserVoiceForLanguage(language = 'en-IN') {
  return Boolean(findBrowserVoice(language))
}
