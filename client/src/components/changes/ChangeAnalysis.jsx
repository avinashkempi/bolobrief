import { Card } from '../common/Card.jsx'
import { ClassificationBadge } from './ClassificationBadge.jsx'
import { Badge } from '../common/Badge.jsx'

export function ChangeAnalysis({ change, approvedScope }) {
  if (!change) return null
  const { analysis, original_text } = change

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* Left: Approved Scope Baseline */}
      <Card className="space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="text-sm font-semibold text-slate-900">Approved Scope Baseline</h3>
          <Badge color="emerald">v{approvedScope?.version || 1} Approved</Badge>
        </div>

        <div className="space-y-3 text-sm">
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">Included Requirements</p>
            <ul className="space-y-1.5">
              {(approvedScope?.content?.functional_requirements || []).map((fr) => (
                <li key={fr.id} className="text-slate-700 flex items-start gap-2">
                  <span className="text-xs font-mono bg-slate-100 px-1.5 py-0.5 rounded text-slate-600 shrink-0">{fr.id}</span>
                  <span>{fr.title}</span>
                </li>
              ))}
            </ul>
          </div>

          {(approvedScope?.content?.exclusions || []).length > 0 && (
            <div className="pt-2 border-t border-slate-100">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1.5">Explicit Exclusions</p>
              <ul className="list-disc list-inside space-y-1 text-slate-600">
                {approvedScope.content.exclusions.map((ex, i) => (
                  <li key={i}>{ex}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </Card>

      {/* Right: New Request Classification */}
      <Card className="space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="text-sm font-semibold text-slate-900">New Client Request Analysis</h3>
          <Badge color="amber">Side-by-Side Comparison</Badge>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-sm text-slate-700">
          <span className="text-xs font-semibold text-slate-500 block mb-1">Client Request:</span>
          &ldquo;{original_text}&rdquo;
        </div>

        {analysis?.overall_assessment && (
          <p className="text-sm text-slate-700 leading-relaxed">{analysis.overall_assessment}</p>
        )}

        <div className="space-y-3">
          {(analysis?.classifications || []).map((item, idx) => (
            <div key={idx} className="border border-slate-200 rounded-lg p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-sm text-slate-900">{item.aspect}</span>
                <ClassificationBadge type={item.classification} />
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">{item.explanation}</p>
              {item.original_scope_reference && (
                <p className="text-[11px] text-slate-400">
                  Reference: <span className="font-medium text-slate-600">{item.original_scope_reference}</span>
                </p>
              )}
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}
