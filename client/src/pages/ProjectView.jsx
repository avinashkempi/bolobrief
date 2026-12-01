import { useState, useEffect, useCallback } from 'react'
import { useParams, useSearchParams, Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, MessageSquare, FileText, AlertTriangle, LayoutList, Plus } from 'lucide-react'
import { getProject, updateRequirement } from '../api/projects.js'
import { sendMessage } from '../api/conversations.js'
import { generateScope } from '../api/scope.js'
import { StatusBadge } from '../components/project/StatusBadge.jsx'
import { Badge } from '../components/common/Badge.jsx'
import { Button } from '../components/common/Button.jsx'
import { Card } from '../components/common/Card.jsx'
import { LoadingSpinner } from '../components/common/LoadingSpinner.jsx'
import { ConversationView } from '../components/conversation/ConversationView.jsx'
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

  const loadProject = useCallback(async () => {
    const { data: res, error: err } = await getProject(id)
    if (err) {
      setError(typeof err === 'string' ? err : err.message || 'Failed to load project')
    } else {
      setData(res)
    }
    setLoading(false)
  }, [id])

  useEffect(() => {
    loadProject()
  }, [loadProject])

  const handleSendMessage = async (text) => {
    setSendingMsg(true)
    const { error: err } = await sendMessage(id, {
      message: text,
      language: data?.project?.language || 'en-IN',
    })
    setSendingMsg(false)
    if (err) {
      setError(typeof err === 'string' ? err : err.message)
      return
    }
    await loadProject()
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

  const tabs = [
    { id: 'overview', label: 'Overview', icon: LayoutList },
    { id: 'conversation', label: `Clarification (${messages.length})`, icon: MessageSquare },
    { id: 'scope', label: `Scope (${scope_versions.length})`, icon: FileText },
    { id: 'changes', label: `Changes (${change_requests.length})`, icon: AlertTriangle },
  ]

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-subtle">
        <div className="space-y-2">
          <Link to="/" className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-ink-muted hover:text-ink-primary">
            <ArrowLeft className="w-3.5 h-3.5" /> All Projects
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-editorial text-4xl text-ink-primary">{project?.name}</h1>
            <StatusBadge status={project?.status} />
            <Badge color="slate">{project?.language}</Badge>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
          {latestScope && (
            <Link to={`/projects/${id}/changes/new`}>
              <Button variant="accent">
                <Plus className="w-4 h-4" /> New Client Request
              </Button>
            </Link>
          )}
        </div>
      </div>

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
            </div>
            {requirements.length === 0 ? (
              <p className="text-sm text-ink-muted">
                No requirements extracted yet. Open the Clarification tab to continue the voice brief.
              </p>
            ) : (
              <ul className="divide-y divide-subtle">
                {requirements.map((r) => {
                  const prov = r.provenance || 'inferred'
                  const nextProv = prov === 'assumed' ? 'confirmed' : prov === 'inferred' ? 'confirmed' : prov === 'confirmed' ? 'client-approved' : 'confirmed'
                  const provColor = prov === 'client-approved' || prov === 'confirmed' ? 'emerald' : prov === 'assumed' ? 'amber' : 'slate'
                  return (
                    <li key={r.id} className="py-3 flex items-start justify-between gap-4 text-sm">
                      <div className="space-y-1">
                        <div>
                          <span className="font-mono text-[10px] uppercase tracking-widest text-accent-ink mr-2">
                            [{r.category}]
                          </span>
                          <span className="text-ink-primary">{r.description}</span>
                        </div>
                        {r.source_quote && (
                          <p className="text-xs text-ink-muted italic">&ldquo;{r.source_quote}&rdquo;</p>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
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
                })}
              </ul>
            )}
          </Card>

          <Card className="space-y-4 bg-surface/60 h-fit">
            <h3 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-primary">
              Next Recommended Step
            </h3>
            {!latestScope ? (
              <div className="space-y-4 text-sm text-ink-muted">
                <p>Continue clarifying requirements with BoloBrief, then generate your formal Project Scope Agreement.</p>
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
        <ConversationView
          messages={messages}
          language={project?.language}
          onSendMessage={handleSendMessage}
          onGenerateScope={handleGenerateScope}
          sending={sendingMsg}
          generatingScope={generatingScope}
        />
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
            change_requests.map((cr) => <ChangeRequestCard key={cr.id} change={cr} />)
          )}
        </div>
      )}
    </div>
  )
}
