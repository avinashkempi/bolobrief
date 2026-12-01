/**
 * Heuristic detector for critical commercial/delivery values (budgets, deadlines, quantities)
 * in transcripts or extracted requirements so users can explicitly confirm them.
 */

const PATTERNS = [
  {
    type: 'budget',
    regex: /(?:₹|rs\.?|inr|rupees|\$|usd|lakhs?|crores?)\s*[\d,.]+(?:\s*(?:to|–|-)\s*[\d,.]+)?(?:\s*(?:k|lakhs?|crores?|thousand|million))?|[\d,.]+\s*(?:lakhs?|crores?|rupees|inr|rs\.?)/gi,
  },
  {
    type: 'deadline',
    regex: /\b\d+(?:\.\d+)?(?:\s*(?:to|–|-)\s*\d+(?:\.\d+)?)?\s*(?:days?|weeks?|months?|years?|hafton|mahine)\b|\b(?:by|before|deadline|within)\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s*\d{0,4}/gi,
  },
  {
    type: 'quantity',
    regex: /\b\d+\s*(?:skus?|products?|users?|vendors?|pages?|screens?|languages?|stores?|locations?)\b/gi,
  },
];

/**
 * Extract unique critical value candidates from text.
 * @param {string} text
 * @returns {Array<{ type: 'budget' | 'deadline' | 'quantity', value: string }>}
 */
export function detectCriticalValues(text) {
  if (!text || typeof text !== 'string') return [];
  const seen = new Set();
  const results = [];

  for (const { type, regex } of PATTERNS) {
    const matches = text.match(regex) || [];
    for (const raw of matches) {
      const value = raw.trim();
      const key = `${type}:${value.toLowerCase()}`;
      if (value && !seen.has(key)) {
        seen.add(key);
        results.push({ type, value });
      }
    }
  }

  return results;
}
