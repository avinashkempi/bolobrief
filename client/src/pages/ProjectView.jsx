import { useState, useEffect, useCallback } from 'react'
import { useParams, useSearchParams, Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, MessageSquare, FileText, AlertTriangle, LayoutList, Plus } from 'lucide-react'
import { getProject } from '../api/projects.js'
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

  if (loading) return <LoadingSpinner label="Loading project..." />
  if (error && !data) {
    return <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 text-sm text-rose-700">{error}</div>
  }

  const { project, messages = [], requirements = [], scope_versions = [], change_requests = [] } = data || {}
  const latestScope = scope_versions[0]

  const tabs = [
    { id: 'overview', label: 'Overview', icon: LayoutList },
    { id: 'conversation', label: `Clarification (${messages.length})`, icon: MessageSquare },
    { id: 'scope', label: `Scope (${scope_versions.length})`, icon: FileText },
    { id: 'changes', label: `Scope Changes (${change_requests.length})`, icon: AlertTriangle },
  ]

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <Link to="/" className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-900">
            <ArrowLeft className="w-3.5 h-3.5" /> All Projects
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{project?.name}</h1>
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
            <Button onClick={handleGenerateScope} disabled={generatingScope || messages.length === 0}>
              <FileText className="w-4 h-4" /> {generatingScope ? 'Generating...' : 'Generate Scope'}
            </Button>
          )}
          {latestScope && (
            <Link to={`/projects/${id}/changes/new`}>
              <Button>
                <Plus className="w-4 h-4" /> New Client Request
              </Button>
            </Link>
          )}
        </div>
      </div>

      {/* Tabs */}
      {generatingScope && (
        <Card>
          <LoadingSpinner label="Generating structured Project Scope Agreement..." />
        </Card>
      )}
      <div className="border-b border-slate-200 flex gap-6 overflow-x-auto">
        {tabs.map((tab) => {
          const Icon = tab.icon
          const active = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSearchParams({ tab: tab.id })}
              className={`inline-flex items-center gap-2 pb-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'border-indigo-600 text-indigo-600'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          )
        })}
      </div>

      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <Card className="lg:col-span-2 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">Extracted Requirements ({requirements.length})</h3>
            {requirements.length === 0 ? (
              <p className="text-sm text-slate-500">No requirements extracted yet. Start a voice conversation in the Clarification tab.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {requirements.map((r) => (
                  <li key={r.id} className="py-2.5 flex items-start justify-between gap-3 text-sm">
                    <div>
                      <span className="text-xs font-medium uppercase text-indigo-600 mr-2">{r.category}</span>
                      <span className="text-slate-800">{r.description}</span>
                    </div>
                    <Badge color={r.priority === 'high' ? 'rose' : r.priority === 'medium' ? 'amber' : 'slate'}>
                      {r.priority}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">Next Recommended Step</h3>
            {!latestScope ? (
              <div className="space-y-3 text-sm text-slate-600">
                <p>Continue clarifying requirements with BoloBrief AI, then generate your formal project scope agreement.</p>
                <Button className="w-full" onClick={() => setSearchParams({ tab: 'conversation' })}>
                  Open Clarification Chat
                </Button>
              </div>
            ) : latestScope.status !== 'approved' ? (
              <div className="space-y-3 text-sm text-slate-600">
                <p>Your draft scope (v{latestScope.version}) is ready for review. Approve it to lock your baseline.</p>
                <Link to={`/projects/${id}/scope`} className="block">
                  <Button className="w-full">Review &amp; Approve Scope</Button>
                </Link>
              </div>
            ) : (
              <div className="space-y-3 text-sm text-slate-600">
                <p>Your scope baseline (v{latestScope.version}) is approved. If the client asks for anything new, record it to detect scope creep.</p>
                <Link to={`/projects/${id}/changes/new`} className="block">
                  <Button className="w-full">Check New Client Request</Button>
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
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Scope Document v{latestScope.version}
                </h3>
                <p className="text-sm text-slate-500 mt-1">{latestScope.content?.project_overview}</p>
              </div>
              <Link to={`/projects/${id}/scope`}>
                <Button>Open Full Scope Editor</Button>
              </Link>
            </div>
          ) : (
            <div className="text-center py-8 space-y-3">
              <p className="text-sm text-slate-500">No scope document generated yet.</p>
              <Button onClick={handleGenerateScope} disabled={generatingScope}>
                {generatingScope ? 'Generating...' : 'Generate Scope Now'}
              </Button>
            </div>
          )}
        </Card>
      )}

      {activeTab === 'changes' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900">Client Change Requests</h3>
            <Link to={`/projects/${id}/changes/new`}>
              <Button size="sm">
                <Plus className="w-4 h-4" /> New Client Request
              </Button>
            </Link>
          </div>
          {change_requests.length === 0 ? (
            <Card className="text-center py-8 text-sm text-slate-500">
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
