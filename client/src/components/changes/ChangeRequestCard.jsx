import { Card } from '../common/Card.jsx'
import { Badge } from '../common/Badge.jsx'
import { Button } from '../common/Button.jsx'
import { Check, X } from 'lucide-react'

export function ChangeRequestCard({ change, onApprove, onReject, loading = false }) {
  if (!change) return null
  const doc = change.change_document || {}
  const statusColor = change.status === 'approved' ? 'emerald' : change.status === 'rejected' ? 'rose' : 'amber'

  return (
    <Card className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Formal Change Request</h3>
          <p className="text-xs text-slate-500">Review proposed timeline and budget impact before updating your project baseline.</p>
        </div>
        <Badge color={statusColor}>{change.status}</Badge>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
        <div className="bg-slate-50 rounded-lg p-3.5">
          <span className="text-xs font-semibold text-slate-500 uppercase">Estimated Additional Timeline</span>
          <p className="mt-1 font-semibold text-slate-900">{doc.estimated_additional_timeline || 'To be estimated'}</p>
        </div>
        <div className="bg-slate-50 rounded-lg p-3.5">
          <span className="text-xs font-semibold text-slate-500 uppercase">Proposed Additional Budget</span>
          <p className="mt-1 font-semibold text-slate-900">{doc.proposed_additional_budget || 'Pending rate confirmation'}</p>
        </div>
      </div>

      {doc.reason_for_change && (
        <div className="text-sm">
          <h4 className="text-xs font-semibold text-slate-500 uppercase mb-1">Reason It Changes Original Agreement</h4>
          <p className="text-slate-700">{doc.reason_for_change}</p>
        </div>
      )}

      {doc.additional_work && (
        <div className="text-sm">
          <h4 className="text-xs font-semibold text-slate-500 uppercase mb-1">Additional Development Work</h4>
          <p className="text-slate-700">{doc.additional_work}</p>
        </div>
      )}

      {(doc.new_requirements || []).length > 0 && (
        <div className="text-sm">
          <h4 className="text-xs font-semibold text-slate-500 uppercase mb-1.5">New Requirements</h4>
          <ul className="list-disc list-inside space-y-1 text-slate-700">
            {doc.new_requirements.map((r, i) => <li key={i}>{r}</li>)}
          </ul>
        </div>
      )}

      {(doc.assumptions || []).length > 0 && (
        <div className="text-sm bg-amber-50/60 border border-amber-200/70 rounded-lg p-3.5">
          <h4 className="text-xs font-semibold text-amber-800 uppercase mb-1">
            Assumptions & Confidence ({doc.confidence_level || 'medium'})
          </h4>
          <ul className="list-disc list-inside space-y-1 text-amber-900 text-xs">
            {doc.assumptions.map((a, i) => <li key={i}>{a}</li>)}
          </ul>
        </div>
      )}

      {change.status === 'pending' && (onApprove || onReject) && (
        <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-100">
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
