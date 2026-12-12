import { Badge } from '../common/Badge.jsx'

const outcomes = {
  'review-ready': { label: 'Review ready', color: 'emerald' },
  'clarification-needed': { label: 'Ready to continue', color: 'blue' },
  'more-input-needed': { label: 'More input needed', color: 'amber' },
}

export function reviewOutcomeLabel(outcome) {
  return outcomes[outcome]?.label || 'Saved review'
}

export function ReviewStatus({ outcome, sample }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <Badge color={outcomes[outcome]?.color} dot>{reviewOutcomeLabel(outcome)}</Badge>
      {Boolean(sample) && <Badge color="amber">Sample</Badge>}
    </span>
  )
}
