import { Badge } from '../common/Badge.jsx'

const STATUS_MAP = {
  draft: { label: 'DRAFT', color: 'slate' },
  clarifying: { label: 'CLARIFYING', color: 'blue' },
  scoped: { label: 'SCOPED', color: 'accent' },
  approved: { label: 'BASELINE LOCKED', color: 'emerald' },
  changed: { label: 'AMENDED', color: 'amber' },
}

export function StatusBadge({ status }) {
  const cfg = STATUS_MAP[status] || { label: (status || 'DRAFT').toUpperCase(), color: 'slate' }
  return <Badge color={cfg.color} dot>{cfg.label}</Badge>
}
