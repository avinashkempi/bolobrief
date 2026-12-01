import { Badge } from '../common/Badge.jsx'

const MAP = {
  already_included: { label: 'ALREADY INCLUDED', color: 'emerald' },
  outside_scope: { label: 'OUTSIDE SCOPE', color: 'rose' },
  modification: { label: 'MODIFICATION', color: 'amber' },
  conflict: { label: 'CONFLICT', color: 'rose' },
  needs_clarification: { label: 'NEEDS CLARIFICATION', color: 'blue' },
}

export function ClassificationBadge({ type }) {
  const cfg = MAP[type] || { label: (type || 'UNKNOWN').toUpperCase(), color: 'slate' }
  return <Badge color={cfg.color} dot>{cfg.label}</Badge>
}
