import { useState, useEffect, useCallback } from 'react'
import { useParams, Link } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, RefreshCw, Printer, Share2, Lock, Plus } from 'lucide-react'
import { getScope, getScopeVersions, updateScope, approveScope, generateScope } from '../api/scope.js'
import { getProject } from '../api/projects.js'
import { getReviewLinks, createReviewLink, revokeReviewLink } from '../api/review.js'
import { Button } from '../components/common/Button.jsx'
import { Badge } from '../components/common/Badge.jsx'
import { Card } from '../components/common/Card.jsx'
import { LoadingSpinner } from '../components/common/LoadingSpinner.jsx'

export default function ScopeView() {
  const { id } = useParams()
  const [project, setProject] = useState(null)
  const [scope, setScope] = useState(null)
  const [versions, setVersions] = useState([])
  const [draftContent, setDraftContent] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState(null)
  const [reviewLinks, setReviewLinks] = useState([])
  const [reviewResponses, setReviewResponses] = useState([])

  const load = useCallback(async () => {
    setLoading(true)
    const [pRes, sRes, vRes, rRes] = await Promise.all([
      getProject(id),
      getScope(id),
      getScopeVersions(id),
      getReviewLinks(id),
    ])
    if (pRes.data?.project) setProject(pRes.data.project)
    if (sRes.data?.scope) {
      setScope(sRes.data.scope)
      setDraftContent(sRes.data.scope.content)
    }
    if (vRes.data?.versions) setVersions(vRes.data.versions)
    if (rRes.data) {
      setReviewLinks(rRes.data.links || [])
      setReviewResponses(rRes.data.responses || [])
    }
    setLoading(false)
  }, [id])

  useEffect(() => {
    load()
  }, [load])

  const isApproved = scope?.status === 'approved'

  const handleSave = async () => {
    if (isApproved) return
    setSaving(true)
    setError(null)
    const { data, error: err } = await updateScope(id, draftContent)
    setSaving(false)
    if (err) {
      setError(typeof err === 'string' ? err : err.message)
    } else if (data?.scope) {
      setScope(data.scope)
      await load()
    }
  }

  const handleApprove = async () => {
    setSaving(true)
    setError(null)
    if (!isApproved && draftContent) {
      await updateScope(id, draftContent)
    }
    const { error: err } = await approveScope(id)
    setSaving(false)
    if (err) {
      setError(typeof err === 'string' ? err : err.message)
    } else {
      await load()
    }
  }

  const handleRegenerate = async () => {
    setSaving(true)
    const { error: err } = await generateScope(id)
    setSaving(false)
    if (err) setError(typeof err === 'string' ? err : err.message)
    else await load()
  }

  const handleShare = async () => {
    const { data: res, error: err } = await createReviewLink(id, { scope_version_id: scope?.id, expires_in_hours: 72, allow_decision: true })
    if (err) {
      setError(typeof err === 'string' ? err : err.message)
      return
    }
    if (res?.link?.token) {
      const shareUrl = `${window.location.origin}/review/${res.link.token}`
      navigator.clipboard?.writeText(shareUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
      await load()
    }
  }

  const handleRevokeLink = async (linkId) => {
    await revokeReviewLink(id, linkId)
    await load()
  }

  if (loading) return <LoadingSpinner label="Loading scope agreement..." />
  if (!scope || !draftContent) {
    return (
      <Card className="text-center py-12 space-y-4">
        <p className="text-sm text-ink-muted">No scope document generated for this project yet.</p>
        <Button variant="accent" onClick={handleRegenerate} disabled={saving}>Generate Scope</Button>
      </Card>
    )
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Toolbar */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-subtle print:hidden">
        <div>
          <Link to={`/projects/${id}`} className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-ink-muted hover:text-ink-primary">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to {project?.name}
          </Link>
          <div className="flex flex-wrap items-center gap-3 mt-2">
            <h1 className="font-editorial text-4xl text-ink-primary">Project Scope Agreement</h1>
            <Badge color={isApproved ? 'emerald' : 'accent'} dot>
              v{scope.version} · {scope.status?.toUpperCase()}
            </Badge>
            {Boolean(scope.demo) && <Badge color="amber">Demo content</Badge>}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => window.print()}>
            <Printer className="w-3.5 h-3.5" /> Export PDF
          </Button>
          <Button variant="secondary" size="sm" onClick={handleShare}>
            <Share2 className="w-3.5 h-3.5" /> {copied ? 'Copied' : 'Share'}
          </Button>
          <Button variant="secondary" size="sm" onClick={handleRegenerate} disabled={saving}>
            <RefreshCw className="w-3.5 h-3.5" /> Regenerate
          </Button>
          {!isApproved && (
            <>
              <Button variant="secondary" size="sm" onClick={handleSave} disabled={saving}>
                Save Draft
              </Button>
              <Button variant="success" size="sm" onClick={handleApprove} disabled={saving}>
                <CheckCircle2 className="w-3.5 h-3.5" /> Approve Baseline
              </Button>
            </>
          )}
          {isApproved && (
            <Link to={`/projects/${id}/changes/new`}>
              <Button variant="accent" size="sm">
                <Plus className="w-3.5 h-3.5" /> New Client Request
              </Button>
            </Link>
          )}
        </div>
      </div>

      {error && (
        <div className="bg-rose-500/10 border border-rose-500/30 rounded-sm p-3.5 text-sm text-[var(--status-danger)]">{error}</div>
      )}

      {saving && (
        <Card>
          <LoadingSpinner label="Updating project scope..." />
        </Card>
      )}

      {isApproved && (
        <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-sm px-4 py-3 text-sm text-[var(--status-success)] flex items-center gap-2.5">
          <Lock className="w-4 h-4 shrink-0" />
          <span>
            <strong>Immutable Approved Baseline:</strong> Locked on <span className="font-mono text-xs">{scope.approved_at}</span>. Evaluate new asks via &ldquo;New Client Request&rdquo;.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Main Printed Agreement Sheet */}
        <div className="lg:col-span-3 bg-elevated border border-subtle rounded-sm divide-y divide-subtle transition-colors duration-150">
          {Boolean(scope.demo) && <p className="hidden print:block p-4 font-semibold">Demo content</p>}
          {/* 01 Overview */}
          <section className="p-6 space-y-3">
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted">
              01 / Project Overview
            </h2>
            {isApproved ? (
              <p className="text-sm text-ink-primary leading-relaxed max-w-[68ch]">{draftContent.project_overview}</p>
            ) : (
              <textarea
                rows={3}
                value={draftContent.project_overview || ''}
                onChange={(e) => setDraftContent({ ...draftContent, project_overview: e.target.value })}
                className="w-full rounded-sm border border-subtle bg-canvas p-3 text-sm text-ink-primary focus:outline-none focus:border-accent"
              />
            )}
          </section>

          {/* 02 Objectives & Deliverables */}
          <section className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-subtle">
            <div className="p-6 space-y-3">
              <h2 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted">
                02A / Objectives
              </h2>
              <ul className="space-y-1.5 text-sm text-ink-primary list-disc list-inside">
                {(draftContent.objectives || []).map((o, i) => <li key={i}>{o}</li>)}
              </ul>
            </div>
            <div className="p-6 space-y-3">
              <h2 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted">
                02B / Deliverables
              </h2>
              <ul className="space-y-1.5 text-sm text-ink-primary list-disc list-inside">
                {(draftContent.deliverables || []).map((d, i) => <li key={i}>{d}</li>)}
              </ul>
            </div>
          </section>

          {/* 03 Functional Requirements */}
          <section className="p-6 space-y-4">
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted">
              03 / Functional Requirements
            </h2>
            <div className="divide-y divide-subtle">
              {(draftContent.functional_requirements || []).map((fr) => (
                <div key={fr.id} className="py-3.5 first:pt-0 last:pb-0 space-y-1.5">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-[11px] bg-surface border border-subtle text-ink-primary px-1.5 py-0.5 rounded-sm">
                      {fr.id}
                    </span>
                    <h3 className="text-sm font-semibold text-ink-primary">{fr.title}</h3>
                  </div>
                  <p className="text-sm text-ink-muted leading-relaxed">{fr.description}</p>
                  {(fr.acceptance_criteria || []).length > 0 && (
                    <ul className="list-disc list-inside text-xs text-ink-muted pl-1 space-y-0.5">
                      {fr.acceptance_criteria.map((ac, idx) => <li key={idx}>{ac}</li>)}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* 04 Exclusions & Assumptions */}
          <section className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-subtle">
            <div className="p-6 space-y-3 bg-rose-500/[0.04]">
              <h2 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-[var(--status-danger)]">
                04A / Explicit Exclusions (Out of Scope)
              </h2>
              <ul className="list-disc list-inside space-y-1.5 text-sm text-ink-primary">
                {(draftContent.exclusions || []).map((ex, i) => <li key={i}>{ex}</li>)}
              </ul>
            </div>
            <div className="p-6 space-y-3">
              <h2 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted">
                04B / Assumptions &amp; Dependencies
              </h2>
              <ul className="list-disc list-inside space-y-1.5 text-sm text-ink-primary">
                {(draftContent.assumptions || []).map((a, i) => <li key={i}>{a}</li>)}
                {(draftContent.technical_dependencies || []).map((t, i) => (
                  <li key={`td-${i}`} className="text-ink-muted">{t}</li>
                ))}
              </ul>
            </div>
          </section>

          {/* 05 Timeline & Budget */}
          <section className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-subtle">
            <div className="p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted">
                  05A / Proposed Timeline
                </h2>
                {draftContent.timeline?.total_weeks && (
                  <Badge color="accent">{draftContent.timeline.total_weeks} WEEKS</Badge>
                )}
              </div>
              <div className="divide-y divide-subtle border border-subtle rounded-sm">
                {(draftContent.timeline?.phases || []).map((ph, i) => (
                  <div key={i} className="px-3 py-2.5 flex justify-between text-sm bg-canvas">
                    <span className="font-medium text-ink-primary">{ph.name}</span>
                    <span className="font-mono text-xs text-accent-ink">{ph.duration}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted">
                  05B / Proposed Budget
                </h2>
                <Badge color="amber">{draftContent.budget?.total || 'TBD'}</Badge>
              </div>
              <div className="divide-y divide-subtle text-sm">
                {(draftContent.budget?.breakdown || []).map((b, i) => (
                  <div key={i} className="flex justify-between py-2">
                    <span className="text-ink-muted">{b.item}</span>
                    <span className="font-mono font-medium text-ink-primary">{b.estimate}</span>
                  </div>
                ))}
              </div>
              {draftContent.budget?.assumptions && (
                <p className="text-xs text-ink-muted pt-1">{draftContent.budget.assumptions}</p>
              )}
            </div>
          </section>
        </div>

        {/* Version History Ledger */}
        <div className="space-y-4 print:hidden">
          <Card className="space-y-3" padding="p-4">
            <h3 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted">
              Version Ledger
            </h3>
            <div className="space-y-2">
              {versions.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    setScope(v)
                    setDraftContent(v.content)
                  }}
                  className={`w-full text-left p-2.5 rounded-sm border text-xs transition-colors cursor-pointer ${
                    scope.id === v.id
                      ? 'border-accent bg-canvas'
                      : 'border-subtle hover:bg-canvas'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono font-semibold text-ink-primary">
                    <span>v{v.version}</span>
                    <Badge color={v.status === 'approved' ? 'emerald' : v.status === 'superseded' ? 'slate' : 'accent'}>
                      {v.status}
                    </Badge>
                  </div>
                  <p className="font-mono text-[10px] text-ink-muted mt-1.5">{v.created_at}</p>
                </button>
              ))}
            </div>
          </Card>

          <Card className="space-y-3" padding="p-4">
            <h3 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-muted">
              Stakeholder Review Links
            </h3>
            {reviewLinks.length === 0 ? (
              <p className="text-xs text-ink-muted">Click Share above to create an expiring read-only review link.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {reviewLinks.map((rl) => (
                  <div key={rl.id} className="p-2 rounded-sm border border-subtle bg-canvas space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[11px] text-ink-primary">v{rl.scope_version}</span>
                      {rl.revoked_at ? (
                        <Badge color="rose">REVOKED</Badge>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleRevokeLink(rl.id)}
                          className="font-mono text-[10px] uppercase tracking-wider text-[var(--status-danger)] hover:underline cursor-pointer"
                        >
                          Revoke
                        </button>
                      )}
                    </div>
                    <p className="font-mono text-[10px] text-ink-muted truncate">/review/{rl.token}</p>
                  </div>
                ))}
              </div>
            )}
            {reviewResponses.length > 0 && (
              <div className="pt-2 border-t border-subtle space-y-1.5">
                <p className="font-mono text-[10px] uppercase tracking-widest text-ink-muted">Responses ({reviewResponses.length})</p>
                {reviewResponses.map((rr) => (
                  <div key={rr.id} className="text-xs text-ink-primary">
                    <span className="font-medium">{rr.reviewer_name}</span>: <span className="font-mono text-[10px] uppercase">{rr.decision}</span>
                    {rr.comment && <p className="text-ink-muted">{rr.comment}</p>}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}
