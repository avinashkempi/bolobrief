import { Badge } from '../common/Badge.jsx'

const STATUS_MAP = {
  draft: { label: 'Draft', color: 'slate' },
  clarifying: { label: 'Clarifying', color: 'blue' },
  scoped: { label: 'Scoped', color: 'indigo' },
  approved: { label: 'Approved Baseline', color: 'emerald' },
  changed: { label: 'Updated (Changed)', color: 'amber' },
}

export function StatusBadge({ status }) {
  const cfg = STATUS_MAP[status] || { label: status || 'Draft', color: 'slate' }
  return <Badge color={cfg.color}>{cfg.label}</Badge>
}
