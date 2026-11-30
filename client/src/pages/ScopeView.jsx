import { useState, useEffect, useCallback } from 'react'
import { useParams, Link } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, RefreshCw, Printer, Share2, Lock, Plus } from 'lucide-react'
import { getScope, getScopeVersions, updateScope, approveScope, generateScope } from '../api/scope.js'
import { getProject } from '../api/projects.js'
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

  const load = useCallback(async () => {
    setLoading(true)
    const [pRes, sRes, vRes] = await Promise.all([
      getProject(id),
      getScope(id),
      getScopeVersions(id),
    ])
    if (pRes.data?.project) setProject(pRes.data.project)
    if (sRes.data?.scope) {
      setScope(sRes.data.scope)
      setDraftContent(sRes.data.scope.content)
    }
    if (vRes.data?.versions) setVersions(vRes.data.versions)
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

  const handleShare = () => {
    navigator.clipboard?.writeText(window.location.href)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  if (loading) return <LoadingSpinner label="Loading scope document..." />
  if (!scope || !draftContent) {
    return (
      <Card className="text-center py-12 space-y-3">
        <p className="text-sm text-slate-600">No scope document generated for this project yet.</p>
        <Button onClick={handleRegenerate} disabled={saving}>Generate Scope</Button>
      </Card>
    )
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div>
          <Link to={`/projects/${id}`} className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-900">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to {project?.name}
          </Link>
          <div className="flex items-center gap-2.5 mt-1">
            <h1 className="text-2xl font-bold text-slate-900">Project Scope Agreement</h1>
            <Badge color={isApproved ? 'emerald' : 'indigo'}>
              v{scope.version} — {scope.status}
            </Badge>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => window.print()}>
            <Printer className="w-3.5 h-3.5" /> Export PDF
          </Button>
          <Button variant="secondary" size="sm" onClick={handleShare}>
            <Share2 className="w-3.5 h-3.5" /> {copied ? 'Link Copied!' : 'Share Link'}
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
              <Button size="sm">
                <Plus className="w-3.5 h-3.5" /> New Client Request
              </Button>
            </Link>
          )}
        </div>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 text-sm text-rose-700">{error}</div>
      )}

      {saving && (
        <Card>
          <LoadingSpinner label="Updating project scope..." />
        </Card>
      )}

      {isApproved && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 text-sm text-emerald-900 flex items-center gap-2">
          <Lock className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>
            <strong>Immutable Approved Baseline:</strong> Approved on {scope.approved_at}. Any new client requests should be evaluated via &ldquo;New Client Request&rdquo; to protect your work.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <div className="lg:col-span-3 space-y-5">
          {/* Overview */}
          <Card className="space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">Project Overview</h2>
            {isApproved ? (
              <p className="text-sm text-slate-700 leading-relaxed">{draftContent.project_overview}</p>
            ) : (
              <textarea
                rows={3}
                value={draftContent.project_overview || ''}
                onChange={(e) => setDraftContent({ ...draftContent, project_overview: e.target.value })}
                className="w-full rounded-lg border border-slate-200 p-2.5 text-sm text-slate-800"
              />
            )}
          </Card>

          {/* Objectives & Deliverables */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <Card className="space-y-2.5">
              <h2 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">Objectives</h2>
              <ul className="list-disc list-inside space-y-1.5 text-sm text-slate-700">
                {(draftContent.objectives || []).map((o, i) => <li key={i}>{o}</li>)}
              </ul>
            </Card>
            <Card className="space-y-2.5">
              <h2 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">Deliverables</h2>
              <ul className="list-disc list-inside space-y-1.5 text-sm text-slate-700">
                {(draftContent.deliverables || []).map((d, i) => <li key={i}>{d}</li>)}
              </ul>
            </Card>
          </div>

          {/* Functional Requirements */}
          <Card className="space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">Functional Requirements</h2>
            <div className="divide-y divide-slate-100">
              {(draftContent.functional_requirements || []).map((fr) => (
                <div key={fr.id} className="py-3 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded">{fr.id}</span>
                    <h3 className="text-sm font-semibold text-slate-900">{fr.title}</h3>
                  </div>
                  <p className="text-sm text-slate-600">{fr.description}</p>
                  {(fr.acceptance_criteria || []).length > 0 && (
                    <ul className="list-disc list-inside text-xs text-slate-500 pl-1">
                      {fr.acceptance_criteria.map((ac, idx) => <li key={idx}>{ac}</li>)}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          </Card>

          {/* Exclusions & Assumptions */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <Card className="space-y-2.5 border-rose-200/70">
              <h2 className="text-sm font-semibold text-rose-800 uppercase tracking-wide">Explicit Exclusions (Out of Scope)</h2>
              <ul className="list-disc list-inside space-y-1.5 text-sm text-slate-700">
                {(draftContent.exclusions || []).map((ex, i) => <li key={i}>{ex}</li>)}
              </ul>
            </Card>
            <Card className="space-y-2.5">
              <h2 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">Assumptions &amp; Dependencies</h2>
              <ul className="list-disc list-inside space-y-1.5 text-sm text-slate-700">
                {(draftContent.assumptions || []).map((a, i) => <li key={i}>{a}</li>)}
                {(draftContent.technical_dependencies || []).map((t, i) => <li key={`td-${i}`} className="text-slate-500">{t}</li>)}
              </ul>
            </Card>
          </div>

          {/* Timeline & Budget */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <Card className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">Proposed Timeline</h2>
                {draftContent.timeline?.total_weeks && (
                  <Badge color="indigo">{draftContent.timeline.total_weeks} weeks</Badge>
                )}
              </div>
              <div className="space-y-2.5">
                {(draftContent.timeline?.phases || []).map((ph, i) => (
                  <div key={i} className="bg-slate-50 rounded-lg p-3 text-sm">
                    <div className="flex justify-between font-medium text-slate-900">
                      <span>{ph.name}</span>
                      <span className="text-xs text-indigo-600">{ph.duration}</span>
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 uppercase tracking-wide">Proposed Budget</h2>
                <Badge color="amber">{draftContent.budget?.total || 'TBD'}</Badge>
              </div>
              <div className="space-y-1.5 text-sm">
                {(draftContent.budget?.breakdown || []).map((b, i) => (
                  <div key={i} className="flex justify-between py-1 border-b border-slate-100 last:border-0">
                    <span className="text-slate-600">{b.item}</span>
                    <span className="font-medium text-slate-900">{b.estimate}</span>
                  </div>
                ))}
              </div>
              {draftContent.budget?.assumptions && (
                <p className="text-xs text-slate-500 pt-1">{draftContent.budget.assumptions}</p>
              )}
            </Card>
          </div>
        </div>

        {/* Version History Sidebar */}
        <div className="space-y-4 print:hidden">
          <Card className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">Scope Version History</h3>
            <div className="space-y-2">
              {versions.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    setScope(v)
                    setDraftContent(v.content)
                  }}
                  className={`w-full text-left p-2.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                    scope.id === v.id
                      ? 'border-indigo-500 bg-indigo-50/50'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between font-semibold text-slate-900">
                    <span>Version {v.version}</span>
                    <Badge color={v.status === 'approved' ? 'emerald' : v.status === 'superseded' ? 'slate' : 'indigo'}>
                      {v.status}
                    </Badge>
                  </div>
                  <p className="text-slate-400 mt-1">{v.created_at}</p>
                </button>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}
