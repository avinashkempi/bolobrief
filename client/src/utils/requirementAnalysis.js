const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'for', 'to', 'of', 'in', 'on', 'with', 'by',
  'is', 'are', 'be', 'will', 'should', 'must', 'can', 'user', 'users', 'system',
])

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f\u0c80-\u0cff\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w))
}

function jaccard(aTokens, bTokens) {
  if (aTokens.length === 0 || bTokens.length === 0) return 0
  const aSet = new Set(aTokens)
  const bSet = new Set(bTokens)
  let intersection = 0
  for (const t of aSet) {
    if (bSet.has(t)) intersection++
  }
  const union = new Set([...aSet, ...bSet]).size
  return union === 0 ? 0 : intersection / union
}

/**
 * Group requirements by category preserving first-seen order.
 */
export function groupRequirementsByCategory(requirements = []) {
  const groups = new Map()
  for (const req of requirements) {
    const cat = req.category || 'feature'
    if (!groups.has(cat)) groups.set(cat, [])
    groups.get(cat).push(req)
  }
  return Array.from(groups.entries()).map(([category, items]) => ({ category, items }))
}

/**
 * Detect potential duplicate requirements and conflicting constraints.
 */
export function detectRequirementIssues(requirements = []) {
  const duplicates = []
  const conflicts = []
  const flaggedIds = new Set()

  const tokenized = requirements.map((r) => ({
    req: r,
    tokens: tokenize(r.description),
    lower: String(r.description || '').toLowerCase(),
  }))

  for (let i = 0; i < tokenized.length; i++) {
    for (let j = i + 1; j < tokenized.length; j++) {
      const a = tokenized[i]
      const b = tokenized[j]

      // Duplicate check
      const sim = jaccard(a.tokens, b.tokens)
      if (sim >= 0.55) {
        duplicates.push({
          ids: [a.req.id, b.req.id],
          reason: `Similar requirements: "${a.req.description.slice(0, 50)}" and "${b.req.description.slice(0, 50)}"`,
        })
        flaggedIds.add(a.req.id)
        flaggedIds.add(b.req.id)
      }

      // Conflict check: multiple distinct budget or deadline constraints, or explicit negation overlap
      const sameCriticalType =
        a.req.critical_value_type &&
        b.req.critical_value_type &&
        a.req.critical_value_type === b.req.critical_value_type &&
        a.lower !== b.lower

      const hasNegationA = /\b(no|not|without|skip|remove|exclude)\b/.test(a.lower)
      const hasNegationB = /\b(no|not|without|skip|remove|exclude)\b/.test(b.lower)
      const opposingPolarity = hasNegationA !== hasNegationB && sim >= 0.3

      if (sameCriticalType || opposingPolarity) {
        conflicts.push({
          ids: [a.req.id, b.req.id],
          reason: sameCriticalType
            ? `Conflicting ${a.req.critical_value_type} constraints detected`
            : `Potentially contradictory requirements: "${a.req.description.slice(0, 45)}" vs "${b.req.description.slice(0, 45)}"`,
        })
        flaggedIds.add(a.req.id)
        flaggedIds.add(b.req.id)
      }
    }
  }

  return { duplicates, conflicts, flaggedIds }
}
