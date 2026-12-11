import { useState, useEffect, useCallback } from 'react'
import { useParams, useSearchParams, Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, MessageSquare, FileText, AlertTriangle, LayoutList, Plus, Pencil, Check, X, Layers, SearchCode, Download } from 'lucide-react'
import { getProject, updateRequirement, exportProject } from '../api/projects.js'
import { groupRequirementsByCategory, detectRequirementIssues } from '../utils/requirementAnalysis.js'
import { sendMessage } from '../api/conversations.js'
import { generateScope } from '../api/scope.js'
import { getInvestigations, runInvestigation } from '../api/feasibility.js'
import { StatusBadge } from '../components/project/StatusBadge.jsx'
import { Badge } from '../components/common/Badge.jsx'
import { Button } from '../components/common/Button.jsx'
import { Card } from '../components/common/Card.jsx'
import { LoadingSpinner } from '../components/common/LoadingSpinner.jsx'
import { ConversationView } from '../components/conversation/ConversationView.jsx'
import { ChangeAnalysis } from '../components/changes/ChangeAnalysis.jsx'
import { ChangeRequestCard } from '../components/changes/ChangeRequestCard.jsx'

export default function ProjectView() {
  const { id } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()

  const activeTab = searchParams.get('tab') || 'overview'
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [sendingMsg, setSendingMsg] = useState(false)
  const [generatingScope, setGeneratingScope] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [groupByCategory, setGroupByCategory] = useState(true)
  const [editingReqId, setEditingReqId] = useState(null)
  const [editDraft, setEditDraft] = useState({ description: '', category: 'feature', priority: 'medium', provenance: 'inferred' })
  const [savingReq, setSavingReq] = useState(false)
  const [investigations, setInvestigations] = useState([])
  const [feasibilityQuestion, setFeasibilityQuestion] = useState('')
  const [feasibilityRepo, setFeasibilityRepo] = useState('')
  const [investigating, setInvestigating] = useState(false)

  const loadProject = useCallback(async () => {
    const [projRes, invRes] = await Promise.all([
      getProject(id),
      getInvestigations(id),
    ])
    if (projRes.error) {
      setError(typeof projRes.error === 'string' ? projRes.error : projRes.error.message || 'Failed to load project')
    } else {
      setData(projRes.data)
    }
    if (invRes.data?.investigations) {
      setInvestigations(invRes.data.investigations)
    }
    setLoading(false)
  }, [id])

  useEffect(() => {
    loadProject()
  }, [loadProject])

  const handleSendMessage = async (text, source) => {
    setSendingMsg(true)
    setError(null)
    const { error: err } = await sendMessage(id, {
      message: text,
      language: source?.language || data?.project?.language || 'en-IN',
      original_transcript: source?.text,
      transcript_demo: Boolean(source?.demo),
    })
    setSendingMsg(false)
    if (err) {
      setError(typeof err === 'string' ? err : err.message)
      return
    }
    await loadProject()
    return true
  }

  const handleGenerateScope = async () => {
    setGeneratingScope(true)
    const { error: err } = await generateScope(id)
    setGeneratingScope(false)
    if (err) {
      setError(typeof err === 'string' ? err : err.message)
      return
    }
    navigate(`/projects/${id}/scope`)
  }

  if (loading) return <LoadingSpinner label="Loading project record..." />
  if (error && !data) {
    return <div className="bg-rose-500/10 border border-rose-500/30 rounded-sm p-4 text-sm text-[var(--status-danger)]">{error}</div>
  }

  const { project, messages = [], requirements = [], scope_versions = [], change_requests = [] } = data || {}
  const latestScope = scope_versions[0]
  const approvedScope = scope_versions.find((scope) => scope.status === 'approved')
  const latestReview = messages.findLast((message) => message.role === 'assistant' && message.review_checks)
  const findings = latestReview ? JSON.parse(latestReview.review_checks) : []
  const hasDemoContent = messages.some((message) => message.demo)
  const reqIssues = detectRequirementIssues(requirements)
  const groupedReqs = groupRequirementsByCategory(requirements)

  const startEditingReq = (r) => {
    setEditingReqId(r.id)
    setEditDraft({
      description: r.description || '',
      category: r.category || 'feature',
      priority: r.priority || 'medium',
      provenance: r.provenance || 'inferred',
    })
  }

  const handleSaveReq = async (reqId) => {
    if (!editDraft.description.trim()) return
    setSavingReq(true)
    const { error: err } = await updateRequirement(id, reqId, {
      description: editDraft.description.trim(),
      category: editDraft.category,
      priority: editDraft.priority,
      provenance: editDraft.provenance,
    })
    setSavingReq(false)
    if (err) {
      setError(typeof err === 'string' ? err : err.message)
      return
    }
    setEditingReqId(null)
    await loadProject()
  }

  const renderRequirementRow = (r) => {
    const prov = r.provenance || 'inferred'
    const nextProv = prov === 'assumed' ? 'confirmed' : prov === 'inferred' ? 'confirmed' : prov === 'confirmed' ? 'client-approved' : 'confirmed'
    const provColor = prov === 'client-approved' || prov === 'confirmed' ? 'emerald' : prov === 'assumed' ? 'amber' : 'slate'
    const isFlagged = reqIssues.flaggedIds.has(r.id)

    if (editingReqId === r.id) {
      return (
        <li key={r.id} className="py-3 space-y-2.5 bg-surface/50 px-2.5 rounded-sm border border-subtle my-1">
          <textarea
            value={editDraft.description}
            onChange={(e) => setEditDraft((d) => ({ ...d, description: e.target.value }))}
            rows={2}
            aria-label="Edit requirement description"
            className="w-full bg-canvas border border-subtle rounded-sm px-2.5 py-1.5 text-sm text-ink-primary focus:outline-none focus:border-accent"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={editDraft.category}
                onChange={(e) => setEditDraft((d) => ({ ...d, category: e.target.value }))}
                aria-label="Requirement category"
                className="bg-canvas border border-subtle rounded-sm px-2 py-1 text-ink-primary"
              >
                <option value="feature">feature</option>
                <option value="constraint">constraint</option>
                <option value="non_functional">non_functional</option>
                <option value="integration">integration</option>
                <option value="ui_ux">ui_ux</option>
                <option value="security">security</option>
                <option value="open_question">open_question</option>
              </select>
              <select
                value={editDraft.priority}
                onChange={(e) => setEditDraft((d) => ({ ...d, priority: e.target.value }))}
                aria-label="Requirement priority"
                className="bg-canvas border border-subtle rounded-sm px-2 py-1 text-ink-primary"
              >
                <option value="high">high</option>
                <option value="medium">medium</option>
                <option value="low">low</option>
              </select>
              <select
                value={editDraft.provenance}
                onChange={(e) => setEditDraft((d) => ({ ...d, provenance: e.target.value }))}
                aria-label="Requirement provenance"
                className="bg-canvas border border-subtle rounded-sm px-2 py-1 text-ink-primary"
              >
                <option value="confirmed">confirmed</option>
                <option value="inferred">inferred</option>
                <option value="assumed">assumed</option>
                <option value="client-approved">client-approved</option>
              </select>
            </div>
            <div className="flex items-center gap-1.5">
              <Button size="sm" variant="secondary" onClick={() => setEditingReqId(null)} disabled={savingReq}>
                <X className="w-3.5 h-3.5" /> Cancel
              </Button>
              <Button size="sm" variant="success" onClick={() => handleSaveReq(r.id)} disabled={savingReq || !editDraft.description.trim()}>
                <Check className="w-3.5 h-3.5" /> Save
              </Button>
            </div>
          </div>
        </li>
      )
    }

    return (
      <li key={r.id} className={`py-3 flex items-start justify-between gap-4 text-sm ${isFlagged ? 'bg-amber-500/5 px-2 -mx-2 rounded-sm' : ''}`}>
        <div className="space-y-1">
          <div>
            {!groupByCategory && (
              <span className="font-mono text-[10px] uppercase tracking-widest text-accent-ink mr-2">
                [{r.category}]
              </span>
            )}
            <span className="text-ink-primary">{r.description}</span>
          </div>
          {r.source_quote && (
            <p className="text-xs text-ink-muted italic">&ldquo;{r.source_quote}&rdquo;</p>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            title="Edit requirement"
            aria-label={`Edit requirement ${r.description}`}
            onClick={() => startEditingReq(r)}
            className="p-1 text-ink-muted hover:text-ink-primary rounded-sm hover:bg-surface cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Click to update requirement provenance"
            onClick={async () => {
              await updateRequirement(id, r.id, { provenance: nextProv })
              loadProject()
            }}
            className="cursor-pointer"
          >
            <Badge color={provColor}>{prov}</Badge>
          </button>
          <Badge color={r.priority === 'high' ? 'rose' : r.priority === 'medium' ? 'amber' : 'slate'}>
            {r.priority}
          </Badge>
        </div>
      </li>
    )
  }

  const handleRunInvestigation = async (e) => {
    e.preventDefault()
    if (!feasibilityQuestion.trim()) return
    setInvestigating(true)
    setError(null)
    const { data: res, error: err } = await runInvestigation(id, {
      question: feasibilityQuestion.trim(),
      repository_ref: feasibilityRepo.trim() || undefined,
    })
    setInvestigating(false)
    if (err) {
      setError(typeof err === 'string' ? err : err.message)
      return
    }
    if (res?.investigation) {
      setInvestigations((prev) => [res.investigation, ...prev])
      setFeasibilityQuestion('')
    }
  }

  const handleExportProject = async () => {
    setExporting(true)
    const { data: bundle, error: err } = await exportProject(id)
    setExporting(false)
    if (err || !bundle) {
      setError(typeof err === 'string' ? err : err?.message || 'Export failed')
      return
    }
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    const safeName = (project?.name || 'project').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'project'
    a.href = url
    a.download = `bolobrief-${safeName}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const tabs = [
    { id: 'overview', label: 'Overview', icon: LayoutList },
    { id: 'conversation', label: `Clarification (${messages.length})`, icon: MessageSquare },
    { id: 'scope', label: `Scope (${scope_versions.length})`, icon: FileText },
    { id: 'changes', label: `Changes (${change_requests.length})`, icon: AlertTriangle },
    { id: 'feasibility', label: `Feasibility (${investigations.length})`, icon: SearchCode },
  ]

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-subtle">
        <div className="space-y-2">
          <Link to="/projects" className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-ink-muted hover:text-ink-primary">
            <ArrowLeft className="w-3.5 h-3.5" /> All Projects
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-editorial text-4xl text-ink-primary">{project?.name}</h1>
            <StatusBadge status={project?.status} />
            {hasDemoContent && <Badge color="amber">Includes demo content</Badge>}
            <Badge color="slate">{project?.language}</Badge>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={handleExportProject} disabled={exporting} aria-label="Export project JSON">
            <Download className="w-4 h-4" /> {exporting ? 'Exporting...' : 'Export JSON'}
          </Button>
          {latestScope ? (
            <Link to={`/projects/${id}/scope`}>
              <Button variant="secondary">
                <FileText className="w-4 h-4" /> View Scope (v{latestScope.version})
              </Button>
            </Link>
          ) : (
            <Button variant="accent" onClick={handleGenerateScope} disabled={generatingScope || messages.length === 0}>
              <FileText className="w-4 h-4" /> {generatingScope ? 'Generating...' : 'Generate Scope'}
            </Button>
          )}
          {approvedScope && (
            <Link to={`/projects/${id}/changes/new`}>
              <Button variant="accent">
                <Plus className="w-4 h-4" /> New Client Request
              </Button>
            </Link>
          )}
        </div>
      </div>

      {error && <p role="alert" className="text-sm text-[var(--status-danger)]">{error}</p>}

      {generatingScope && (
        <Card>
          <LoadingSpinner label="Drafting structured Project Scope Agreement..." />
        </Card>
      )}

      {/* Architectural Underline Tabs */}
      <div className="flex items-center gap-6 border-b border-subtle overflow-x-auto">
        {tabs.map((tab) => {
          const Icon = tab.icon
          const active = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSearchParams({ tab: tab.id })}
              className={`inline-flex items-center gap-2 pb-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer -mb-px ${
                active
                  ? 'border-accent text-ink-primary'
                  : 'border-transparent text-ink-muted hover:text-ink-primary'
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? 'text-accent' : 'text-ink-muted'}`} />
              <span>{tab.label}</span>
            </button>
          )
        })}
      </div>

      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-2 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-subtle">
              <h3 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-primary">
                Extracted Requirements ({requirements.length})
              </h3>
              {requirements.length > 0 && (
                <button
                  type="button"
                  onClick={() => setGroupByCategory((g) => !g)}
                  className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-ink-muted hover:text-ink-primary px-2 py-1 rounded-sm border border-subtle cursor-pointer"
                >
                  <Layers className="w-3 h-3" /> {groupByCategory ? 'Grouped' : 'Flat List'}
                </button>
              )}
            </div>

            {(reqIssues.conflicts.length > 0 || reqIssues.duplicates.length > 0) && (
              <div className="bg-amber-500/10 border border-amber-500/30 rounded-sm p-3 text-xs space-y-1">
                <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--status-warning)] font-semibold">
                  Potential Duplicates or Conflicts Detected
                </p>
                {reqIssues.conflicts.map((c, idx) => (
                  <p key={`c-${idx}`} className="text-[var(--status-danger)]">Conflict: {c.reason}</p>
                ))}
                {reqIssues.duplicates.map((d, idx) => (
                  <p key={`d-${idx}`} className="text-[var(--status-warning)]">Duplicate: {d.reason}</p>
                ))}
              </div>
            )}

            {requirements.length === 0 ? (
              <p className="text-sm text-ink-muted">
                No requirements extracted yet. Open the Clarification tab to continue the voice brief.
              </p>
            ) : groupByCategory ? (
              <div className="space-y-4">
                {groupedReqs.map(({ category, items }) => (
                  <div key={category} className="space-y-1">
                    <div className="flex items-center justify-between border-b border-subtle pb-1">
                      <span className="font-mono text-[10px] uppercase tracking-widest text-ink-muted">
                        {category} ({items.length})
                      </span>
                    </div>
                    <ul className="divide-y divide-subtle">
                      {items.map(renderRequirementRow)}
                    </ul>
                  </div>
                ))}
              </div>
            ) : (
              <ul className="divide-y divide-subtle">
                {requirements.map(renderRequirementRow)}
              </ul>
            )}
          </Card>

          <Card className="space-y-4 bg-surface/60 h-fit">
            <h3 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-primary">
              Next Recommended Step
            </h3>
            {!latestScope ? (
              <div className="space-y-4 text-sm text-ink-muted">
                <p>Continue clarifying requirements with Spot the Gap, then generate your formal Project Scope Agreement.</p>
                <Button variant="primary" className="w-full" onClick={() => setSearchParams({ tab: 'conversation' })}>
                  Open Clarification Chat
                </Button>
              </div>
            ) : latestScope.status !== 'approved' ? (
              <div className="space-y-4 text-sm text-ink-muted">
                <p>Your draft scope (v{latestScope.version}) is ready for review. Approve it to lock your immutable baseline.</p>
                <Link to={`/projects/${id}/scope`} className="block">
                  <Button variant="accent" className="w-full">Review &amp; Approve Scope</Button>
                </Link>
              </div>
            ) : (
              <div className="space-y-4 text-sm text-ink-muted">
                <p>Scope baseline v{latestScope.version} is locked. Record any new client ask here to detect scope creep.</p>
                <Link to={`/projects/${id}/changes/new`} className="block">
                  <Button variant="accent" className="w-full">Check New Client Request</Button>
                </Link>
              </div>
            )}
          </Card>
        </div>
      )}

      {activeTab === 'conversation' && (
        <div className="space-y-5">
          {findings.length > 0 && (
            <section aria-labelledby="brief-findings" className="space-y-3">
              <h2 id="brief-findings" className="font-editorial text-3xl">What to confirm</h2>
              {latestReview.demo === 1 && <p className="text-sm text-[var(--status-warning)]">Demo findings from the sample project.</p>}
              <ul className="border-y border-subtle divide-y divide-subtle">
                {findings.map((finding, index) => (
                  <li key={index} className="py-3 space-y-1">
                    <p className="text-xs font-medium text-ink-muted">{finding.item}</p>
                    {finding.source_quote && <blockquote className="border-l-2 border-strong pl-2 text-sm text-ink-muted">{finding.source_quote}</blockquote>}
                    <p className="text-sm">{finding.question}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <ConversationView
            messages={messages}
            language={project?.language}
            onSendMessage={handleSendMessage}
            onGenerateScope={handleGenerateScope}
            sending={sendingMsg}
            generatingScope={generatingScope}
          />
        </div>
      )}

      {activeTab === 'scope' && (
        <Card className="space-y-4">
          {latestScope ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <span className="font-mono text-[11px] uppercase tracking-widest text-accent-ink">
                  SCOPE AGREEMENT v{latestScope.version}
                </span>
                <p className="text-sm text-ink-muted max-w-2xl">{latestScope.content?.project_overview}</p>
              </div>
              <Link to={`/projects/${id}/scope`} className="shrink-0">
                <Button>Open Full Scope Editor</Button>
              </Link>
            </div>
          ) : (
            <div className="text-center py-8 space-y-3">
              <p className="text-sm text-ink-muted">No scope document generated yet.</p>
              <Button variant="accent" onClick={handleGenerateScope} disabled={generatingScope}>
                {generatingScope ? 'Generating...' : 'Generate Scope Now'}
              </Button>
            </div>
          )}
        </Card>
      )}

      {activeTab === 'changes' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-primary">
              Client Change Requests
            </h3>
            <Link to={`/projects/${id}/changes/new`}>
              <Button variant="accent" size="sm">
                <Plus className="w-3.5 h-3.5" /> New Client Request
              </Button>
            </Link>
          </div>
          {change_requests.length === 0 ? (
            <Card className="text-center py-8 text-sm text-ink-muted">
              No scope change requests logged yet.
            </Card>
          ) : (
            change_requests.map((cr) => (
              <div key={cr.id} className="space-y-3">
                <ChangeRequestCard change={cr} />
                <details>
                  <summary className="cursor-pointer text-sm">View comparison and evidence</summary>
                  <div className="mt-3"><ChangeAnalysis change={cr} approvedScope={scope_versions.find((scope) => scope.id === (cr.baseline_scope_version_id || cr.scope_version_id))} /></div>
                </details>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'feasibility' && (
        <div className="space-y-6">
          <Card className="space-y-4">
            <h3 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-primary">
              Technical Feasibility Investigation (Read-Only)
            </h3>
            <form onSubmit={handleRunInvestigation} className="space-y-3">
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-widest text-ink-muted mb-1">
                  Technical Question
                </label>
                <input
                  type="text"
                  value={feasibilityQuestion}
                  onChange={(e) => setFeasibilityQuestion(e.target.value)}
                  placeholder="e.g. Can our current Express routes support multi-level approvals?"
                  className="w-full bg-canvas border border-subtle rounded-sm px-3 py-2 text-sm text-ink-primary focus:outline-none focus:border-accent"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-widest text-ink-muted mb-1">
                  Read-Only Repository (Optional — local path or GitHub owner/repo)
                </label>
                <input
                  type="text"
                  value={feasibilityRepo}
                  onChange={(e) => setFeasibilityRepo(e.target.value)}
                  placeholder="e.g. owner/repo or /path/to/repo"
                  className="w-full bg-canvas border border-subtle rounded-sm px-3 py-2 text-sm font-mono text-ink-primary focus:outline-none focus:border-accent"
                />
              </div>
              <Button type="submit" variant="accent" disabled={investigating || !feasibilityQuestion.trim()}>
                <SearchCode className="w-4 h-4" /> {investigating ? 'Investigating...' : 'Run Read-Only Investigation'}
              </Button>
            </form>
          </Card>

          {investigations.map((inv) => {
            const rep = inv.report || {}
            return (
              <Card key={inv.id} className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle pb-3">
                  <div>
                    <p className="text-sm font-medium text-ink-primary">{inv.question}</p>
                    {inv.repository_ref && (
                      <p className="font-mono text-[11px] text-ink-muted mt-0.5">Repo: {inv.repository_ref}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge color={rep.repo_connected ? 'emerald' : 'amber'}>
                      {rep.repo_connected ? 'REPO VERIFIED' : 'GENERAL (NO REPO)'}
                    </Badge>
                    <Badge color={rep.conclusion === 'feasible' ? 'emerald' : rep.conclusion === 'not_feasible' ? 'rose' : 'amber'}>
                      {(rep.conclusion || 'unclear').replace(/_/g, ' ').toUpperCase()}
                    </Badge>
                  </div>
                </div>

                <p className="text-sm text-ink-primary leading-relaxed">{rep.summary}</p>

                {(rep.verified_findings || []).length > 0 && (
                  <div className="space-y-2">
                    <h4 className="font-mono text-[10px] uppercase tracking-widest text-[var(--status-success)]">
                      Verified Code Evidence
                    </h4>
                    <ul className="space-y-2">
                      {rep.verified_findings.map((f, idx) => (
                        <li key={idx} className="bg-canvas border border-subtle rounded-sm p-2.5 text-xs space-y-1">
                          <p className="font-medium text-ink-primary">{f.claim}</p>
                          <p className="font-mono text-[11px] text-ink-muted">
                            {f.file_path}:{f.start_line}–{f.end_line}
                          </p>
                          {f.snippet && (
                            <pre className="font-mono text-[11px] bg-surface p-2 rounded-sm overflow-x-auto text-ink-primary">
                              {f.snippet}
                            </pre>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {((rep.assumptions || []).length > 0 || (rep.unknowns || []).length > 0) && (
                  <div className="bg-amber-500/10 border border-amber-500/25 rounded-sm p-3 text-xs space-y-1">
                    <h4 className="font-mono text-[10px] uppercase tracking-widest text-[var(--status-warning)]">
                      Assumptions &amp; Unknowns
                    </h4>
                    {(rep.assumptions || []).map((a, i) => <p key={`a-${i}`} className="text-[var(--status-warning)]">• {a}</p>)}
                    {(rep.unknowns || []).map((u, i) => <p key={`u-${i}`} className="text-[var(--status-warning)]">? {u}</p>)}
                  </div>
                )}
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
