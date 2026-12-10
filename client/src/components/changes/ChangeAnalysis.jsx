import { Card } from '../common/Card.jsx'
import { ClassificationBadge } from './ClassificationBadge.jsx'
import { Badge } from '../common/Badge.jsx'

export function ChangeAnalysis({ change, approvedScope }) {
  if (!change) return null
  const { analysis, original_text } = change

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Left: Approved Scope Baseline */}
      <Card className="space-y-4">
        <div className="flex items-center justify-between border-b border-subtle pb-3">
          <h3 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-primary">
            Approved Baseline
          </h3>
          <Badge color="emerald" dot>{approvedScope ? `v${approvedScope.version} AT REVIEW` : 'Snapshot unavailable'}</Badge>
        </div>

        <div className="space-y-4 text-sm">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-widest text-ink-muted mb-2">
              Included Requirements
            </p>
            <ul className="divide-y divide-subtle">
              {(approvedScope?.content?.functional_requirements || []).map((fr) => (
                <li key={fr.id} className="py-2 text-ink-primary flex items-start gap-2.5">
                  <span className="font-mono text-[10px] bg-surface border border-subtle px-1.5 py-0.5 rounded-sm text-ink-muted shrink-0">
                    {fr.id}
                  </span>
                  <span>{fr.title}</span>
                </li>
              ))}
            </ul>
          </div>

          {(approvedScope?.content?.exclusions || []).length > 0 && (
            <div className="pt-3 border-t border-subtle">
              <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--status-danger)] mb-2">
                Explicit Exclusions
              </p>
              <ul className="list-disc list-inside space-y-1 text-ink-muted">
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
        <div className="flex items-center justify-between border-b border-subtle pb-3">
          <h3 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-primary">
            New Request Analysis
          </h3>
          {analysis?.demo && <Badge color="amber">Demo comparison</Badge>}
        </div>

        <div className="bg-canvas border border-subtle rounded-sm p-3.5 text-sm text-ink-primary">
          <span className="font-mono text-[10px] uppercase tracking-widest text-ink-muted block mb-1">
            Client Request
          </span>
          &ldquo;{original_text}&rdquo;
        </div>

        {analysis?.overall_assessment && (
          <p className="text-sm text-ink-muted leading-relaxed">{analysis.overall_assessment}</p>
        )}

        <div className="divide-y divide-subtle border border-subtle rounded-sm">
          {(analysis?.classifications || []).map((item, idx) => (
            <div key={idx} className="p-3.5 space-y-2 bg-elevated">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-sm text-ink-primary">{item.aspect}</span>
                <ClassificationBadge type={item.classification} />
              </div>
              <p className="text-xs text-ink-muted leading-relaxed">{item.explanation}</p>
              {item.original_scope_reference && (
                <p className="font-mono text-[10px] text-ink-muted">
                  REF: <span className="text-ink-primary">{item.original_scope_reference}</span>
                </p>
              )}
              {approvedScope?.content?.functional_requirements
                ?.filter((requirement) => requirement.id && item.original_scope_reference?.includes(requirement.id))
                .map((requirement) => (
                  <blockquote key={requirement.id} className="border-l-2 border-strong pl-2 text-xs text-ink-muted">
                    {requirement.description || requirement.title}
                  </blockquote>
                ))}
              <p className="text-xs text-ink-primary"><strong>Confirm</strong> {item.confirm || `Check “${item.aspect}” with the client against the cited scope and agree what should be included.`}</p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}
