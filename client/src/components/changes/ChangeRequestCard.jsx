import { Card } from '../common/Card.jsx'
import { Badge } from '../common/Badge.jsx'
import { Button } from '../common/Button.jsx'
import { Check, X, Clock } from 'lucide-react'

export function ChangeRequestCard({ change, onApprove, onReject, onDefer, loading = false }) {
  if (!change) return null
  const doc = change.change_document || {}
  const statusColor =
    change.status === 'approved'
      ? 'emerald'
      : change.status === 'rejected'
        ? 'rose'
        : change.status === 'deferred'
          ? 'slate'
          : 'amber'

  return (
    <Card className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle pb-3">
        <div>
          <h3 className="font-editorial text-2xl text-ink-primary">Formal Change Request</h3>
          <p className="text-xs text-ink-muted">
            Review proposed timeline and budget impact before amending your project baseline.
          </p>
        </div>
        <div className="flex gap-2">
          {change.analysis?.demo && <Badge color="amber">Demo change</Badge>}
          <Badge color={statusColor} dot>{(change.status || 'pending').toUpperCase()}</Badge>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 border border-subtle rounded-sm divide-y md:divide-y-0 md:divide-x divide-subtle text-sm">
        <div className="bg-canvas p-4">
          <span className="font-mono text-[10px] uppercase tracking-widest text-ink-muted">
            Additional Timeline
          </span>
          <p className="mt-1 font-semibold text-ink-primary">
            {doc.estimated_additional_timeline || 'To be estimated'}
          </p>
        </div>
        <div className="bg-canvas p-4">
          <span className="font-mono text-[10px] uppercase tracking-widest text-ink-muted">
            Additional Budget
          </span>
          <p className="mt-1 font-semibold text-ink-primary">
            {doc.proposed_additional_budget || 'Pending rate confirmation'}
          </p>
        </div>
      </div>

      {doc.reason_for_change && (
        <div className="text-sm space-y-1">
          <h4 className="font-mono text-[10px] uppercase tracking-widest text-ink-muted">
            Reason It Changes Original Agreement
          </h4>
          <p className="text-ink-primary leading-relaxed">{doc.reason_for_change}</p>
        </div>
      )}

      {doc.additional_work && (
        <div className="text-sm space-y-1">
          <h4 className="font-mono text-[10px] uppercase tracking-widest text-ink-muted">
            Additional Development Work
          </h4>
          <p className="text-ink-primary leading-relaxed">{doc.additional_work}</p>
        </div>
      )}

      {(doc.new_requirements || []).length > 0 && (
        <div className="text-sm space-y-1.5">
          <h4 className="font-mono text-[10px] uppercase tracking-widest text-ink-muted">
            New Requirements
          </h4>
          <ul className="list-disc list-inside space-y-1 text-ink-primary">
            {doc.new_requirements.map((r, i) => <li key={i}>{r}</li>)}
          </ul>
        </div>
      )}

      {(doc.assumptions || []).length > 0 && (
        <div className="text-sm bg-amber-500/10 border border-amber-500/25 rounded-sm p-3.5 space-y-1.5">
          <h4 className="font-mono text-[10px] uppercase tracking-widest text-[var(--status-warning)]">
            Assumptions &amp; Confidence ({doc.confidence_level || 'medium'})
          </h4>
          <ul className="list-disc list-inside space-y-1 text-[var(--status-warning)] text-xs">
            {doc.assumptions.map((a, i) => <li key={i}>{a}</li>)}
          </ul>
        </div>
      )}

      {change.status === 'pending' && (onApprove || onReject || onDefer) && (
        <div className="flex flex-wrap items-center justify-end gap-3 pt-3 border-t border-subtle">
          {onDefer && (
            <Button variant="secondary" onClick={() => onDefer(change.id)} disabled={loading}>
              <Clock className="w-4 h-4" /> Defer
            </Button>
          )}
          {onReject && (
            <Button variant="secondary" onClick={() => onReject(change.id)} disabled={loading}>
              <X className="w-4 h-4" /> Reject Change
            </Button>
          )}
          {onApprove && (
            <Button variant="success" onClick={() => onApprove(change.id)} disabled={loading}>
              <Check className="w-4 h-4" /> Approve &amp; Create New Scope Version
            </Button>
          )}
        </div>
      )}
    </Card>
  )
}
