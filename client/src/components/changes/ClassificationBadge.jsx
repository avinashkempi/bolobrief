import { Badge } from '../common/Badge.jsx'

const MAP = {
  already_included: { label: 'Already Included', color: 'emerald' },
  outside_scope: { label: 'Outside Original Scope', color: 'rose' },
  modification: { label: 'Modification to Scope', color: 'amber' },
  needs_clarification: { label: 'Needs Clarification', color: 'blue' },
}

export function ClassificationBadge({ type }) {
  const cfg = MAP[type] || { label: type || 'Unknown', color: 'slate' }
  return <Badge color={cfg.color}>{cfg.label}</Badge>
}
