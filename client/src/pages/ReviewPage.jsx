import { useState, useEffect, useCallback } from 'react'
import { useParams } from 'react-router-dom'
import { Lock, CheckCircle2, MessageSquare, AlertTriangle } from 'lucide-react'
import { getPublicReview, submitPublicReview } from '../api/review.js'
import { Badge } from '../components/common/Badge.jsx'
import { Button } from '../components/common/Button.jsx'
import { Card } from '../components/common/Card.jsx'
import { LoadingSpinner } from '../components/common/LoadingSpinner.jsx'

export default function ReviewPage() {
  const { token } = useParams()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [reviewerName, setReviewerName] = useState('')
  const [decision, setDecision] = useState('comment')
  const [comment, setComment] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submittedMsg, setSubmittedMsg] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    const { data: res, error: err } = await getPublicReview(token)
    if (err) {
      setError(typeof err === 'string' ? err : err.message || 'Review link unavailable')
    } else {
      setData(res)
    }
    setLoading(false)
  }, [token])

  useEffect(() => {
    load()
  }, [load])

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!reviewerName.trim()) return
    setSubmitting(true)
    setError(null)
    const { error: err } = await submitPublicReview(token, {
      reviewer_name: reviewerName.trim(),
      decision,
      comment: comment.trim(),
    })
    setSubmitting(false)
    if (err) {
      setError(typeof err === 'string' ? err : err.message)
      return
    }
    setSubmittedMsg('Your review response has been recorded.')
    setComment('')
    await load()
  }

  if (loading) return <LoadingSpinner label="Loading shared scope review..." />
  if (error && !data) {
    return (
      <div className="max-w-2xl mx-auto py-12">
        <Card className="text-center py-10 space-y-2">
          <AlertTriangle className="w-6 h-6 text-[var(--status-danger)] mx-auto" />
          <h1 className="font-editorial text-2xl text-ink-primary">Review Link Unavailable</h1>
          <p className="text-sm text-ink-muted">{error}</p>
        </Card>
      </div>
    )
  }

  const { project, scope, allow_decision: allowDecision, expires_at: expiresAt, responses = [] } = data || {}
  const content = scope?.content || {}

  return (
    <div className="max-w-4xl mx-auto space-y-6 py-4 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-subtle">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-widest text-ink-muted">
            READ-ONLY STAKEHOLDER REVIEW
          </p>
          <h1 className="font-editorial text-4xl text-ink-primary mt-1">{project?.name}</h1>
          <p className="font-mono text-xs text-ink-muted mt-1">
            Scope v{scope?.version} ({scope?.status?.toUpperCase()}) · Expires {new Date(expiresAt).toLocaleString()}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {Boolean(scope?.demo) && <Badge color="amber">Demo content</Badge>}
          <Badge color="emerald" dot><Lock className="w-3 h-3" /> Read-Only Snapshot</Badge>
        </div>
      </div>

      <Card className="space-y-4">
        <h2 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted">
          Project Overview
        </h2>
        <p className="text-sm text-ink-primary leading-relaxed">{content.project_overview}</p>

        {(content.deliverables || []).length > 0 && (
          <div className="pt-3 border-t border-subtle space-y-1.5">
            <h3 className="font-mono text-[10px] uppercase tracking-widest text-ink-muted">In-Scope Deliverables</h3>
            <ul className="list-disc list-inside text-sm text-ink-primary space-y-1">
              {content.deliverables.map((d, i) => <li key={i}>{d}</li>)}
            </ul>
          </div>
        )}

        {(content.exclusions || []).length > 0 && (
          <div className="pt-3 border-t border-subtle space-y-1.5">
            <h3 className="font-mono text-[10px] uppercase tracking-widest text-ink-muted">Exclusions</h3>
            <ul className="list-disc list-inside text-sm text-ink-muted space-y-1">
              {content.exclusions.map((ex, i) => <li key={i}>{ex}</li>)}
            </ul>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-subtle text-sm">
          <div>
            <span className="font-mono text-[10px] uppercase tracking-widest text-ink-muted">Budget</span>
            <p className="font-semibold text-ink-primary mt-0.5">{content.budget?.total || 'Not specified'}</p>
          </div>
          <div>
            <span className="font-mono text-[10px] uppercase tracking-widest text-ink-muted">Timeline</span>
            <p className="font-semibold text-ink-primary mt-0.5">
              {content.timeline?.total_weeks ? `${content.timeline.total_weeks} weeks` : 'Not specified'}
            </p>
          </div>
        </div>
      </Card>

      <Card className="space-y-4">
        <h2 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-primary">
          Submit Review Feedback
        </h2>
        {error && <p className="text-xs text-[var(--status-danger)]">{error}</p>}
        {submittedMsg && <p className="text-xs text-[var(--status-success)]">{submittedMsg}</p>}
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-mono text-[10px] uppercase tracking-widest text-ink-muted mb-1">
                Your Name (Required)
              </label>
              <input
                type="text"
                value={reviewerName}
                onChange={(e) => setReviewerName(e.target.value)}
                placeholder="e.g. Priya Sharma"
                required
                className="w-full bg-canvas border border-subtle rounded-sm px-3 py-2 text-sm text-ink-primary"
              />
            </div>
            <div>
              <label className="block font-mono text-[10px] uppercase tracking-widest text-ink-muted mb-1">
                Action
              </label>
              <select
                value={decision}
                onChange={(e) => setDecision(e.target.value)}
                className="w-full bg-canvas border border-subtle rounded-sm px-3 py-2 text-sm text-ink-primary"
              >
                <option value="comment">Comment Only</option>
                {allowDecision && <option value="approved">Approve Scope</option>}
                {allowDecision && <option value="changes_requested">Request Changes</option>}
              </select>
            </div>
          </div>
          <div>
            <label className="block font-mono text-[10px] uppercase tracking-widest text-ink-muted mb-1">
              Notes / Clarifications
            </label>
            <textarea
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Add comments or requested adjustments..."
              className="w-full bg-canvas border border-subtle rounded-sm px-3 py-2 text-sm text-ink-primary"
            />
          </div>
          <Button type="submit" variant="accent" disabled={submitting || !reviewerName.trim()}>
            <CheckCircle2 className="w-4 h-4" /> {submitting ? 'Submitting...' : 'Submit Response'}
          </Button>
        </form>
      </Card>

      {responses.length > 0 && (
        <Card className="space-y-3">
          <h2 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted">
            Recorded Stakeholder Responses ({responses.length})
          </h2>
          <ul className="divide-y divide-subtle text-sm">
            {responses.map((r) => (
              <li key={r.id} className="py-2.5 flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium text-ink-primary">
                    <MessageSquare className="w-3.5 h-3.5 inline mr-1.5 text-ink-muted" />
                    {r.reviewer_name}
                  </p>
                  {r.comment && <p className="text-ink-muted text-xs mt-1">{r.comment}</p>}
                </div>
                <Badge color={r.decision === 'approved' ? 'emerald' : r.decision === 'changes_requested' ? 'rose' : 'slate'}>
                  {r.decision.replace(/_/g, ' ').toUpperCase()}
                </Badge>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}
