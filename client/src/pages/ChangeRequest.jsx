import { useState, useEffect, useCallback } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Keyboard } from 'lucide-react'
import { getProject } from '../api/projects.js'
import { transcribeAudio } from '../api/conversations.js'
import { analyzeChange, approveChange, rejectChange, deferChange } from '../api/changes.js'
import { useAudioRecorder } from '../hooks/useAudioRecorder.js'
import { MicrophoneButton } from '../components/voice/MicrophoneButton.jsx'
import { WaveformDisplay } from '../components/voice/WaveformDisplay.jsx'
import { TranscriptEditor } from '../components/voice/TranscriptEditor.jsx'
import { ChangeAnalysis } from '../components/changes/ChangeAnalysis.jsx'
import { ChangeRequestCard } from '../components/changes/ChangeRequestCard.jsx'
import { Card } from '../components/common/Card.jsx'
import { LoadingSpinner } from '../components/common/LoadingSpinner.jsx'

export default function ChangeRequest() {
  const { id } = useParams()
  const navigate = useNavigate()

  const [project, setProject] = useState(null)
  const [approvedScope, setApprovedScope] = useState(null)
  const [step, setStep] = useState('record') // 'record' | 'review' | 'result'
  const [requestText, setRequestText] = useState('')
  const [isDemo, setIsDemo] = useState(false)
  const [processingAudio, setProcessingAudio] = useState(false)
  const [analyzing, setAnalyzing] = useState(false)
  const [actionLoading, setActionLoading] = useState(false)
  const [changeResult, setChangeResult] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)

  const {
    isRecording,
    startRecording,
    stopRecording,
    resetRecording,
    audioBlob,
    duration,
    audioLevel,
    error: micError,
  } = useAudioRecorder()

  const load = useCallback(async () => {
    const { data, error: err } = await getProject(id)
    if (err) {
      setError(typeof err === 'string' ? err : err.message)
    } else if (data) {
      setProject(data.project)
      const approved = (data.scope_versions || []).find((s) => s.status === 'approved')
      setApprovedScope(approved || null)
    }
    setLoading(false)
  }, [id])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    if (!audioBlob || isRecording) return
    let cancelled = false

    const run = async () => {
      setProcessingAudio(true)
      setError(null)
      const { data, error: err } = await transcribeAudio(audioBlob, project?.language || 'en-IN', 'change_request')
      if (cancelled) return
      setProcessingAudio(false)
      if (err) {
        setError(typeof err === 'string' ? err : err.message || 'Transcription failed')
        setStep('review')
        return
      }
      if (data?.text) {
        setRequestText(data.text)
        setIsDemo(Boolean(data.demo))
      }
      setStep('review')
    }

    run()
    return () => { cancelled = true }
  }, [audioBlob, isRecording, project?.language])

  const handleAnalyze = async () => {
    if (!requestText.trim()) return
    setAnalyzing(true)
    setError(null)
    const { data, error: err } = await analyzeChange(id, {
      description: requestText.trim(),
      language: project?.language || 'en-IN',
    })
    setAnalyzing(false)

    if (err) {
      setError(typeof err === 'string' ? err : err.message || 'Analysis failed')
      return
    }
    setChangeResult(data.change)
    setStep('result')
  }

  const handleApproveChange = async (changeId) => {
    setActionLoading(true)
    const { data, error: err } = await approveChange(id, changeId)
    setActionLoading(false)
    if (err) {
      setError(typeof err === 'string' ? err : err.message)
      return
    }
    setChangeResult(data.change)
    navigate(`/projects/${id}/scope`)
  }

  const handleRejectChange = async (changeId) => {
    setActionLoading(true)
    const { data, error: err } = await rejectChange(id, changeId)
    setActionLoading(false)
    if (err) {
      setError(typeof err === 'string' ? err : err.message)
      return
    }
    setChangeResult(data.change)
  }

  const handleDeferChange = async (changeId) => {
    setActionLoading(true)
    const { data, error: err } = await deferChange(id, changeId)
    setActionLoading(false)
    if (err) {
      setError(typeof err === 'string' ? err : err.message)
      return
    }
    setChangeResult(data.change)
  }

  if (loading) return <LoadingSpinner label="Loading project baseline..." />

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="pb-4 border-b border-subtle">
        <Link to={`/projects/${id}`} className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-ink-muted hover:text-ink-primary">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to {project?.name}
        </Link>
        <p className="font-mono text-[11px] uppercase tracking-widest text-ink-muted mt-3">
          SCOPE CREEP EVALUATION
        </p>
        <h1 className="font-editorial text-4xl text-ink-primary mt-1">
          New Client Request
        </h1>
        <p className="text-sm text-ink-muted mt-1">
          Speak or paste the client&apos;s new ask. BoloBrief will compare it against your locked v{approvedScope?.version || 1} baseline.
        </p>
      </div>

      {(error || micError) && (
        <div className="bg-rose-500/10 border border-rose-500/30 rounded-sm p-3.5 text-sm text-[var(--status-danger)]">
          {error || micError}
        </div>
      )}

      {step === 'record' && (
        <Card className="studio-grid py-14 flex flex-col items-center justify-center space-y-6 text-center">
          <MicrophoneButton
            state={processingAudio ? 'processing' : isRecording ? 'recording' : 'idle'}
            duration={duration}
            onStart={startRecording}
            onStop={stopRecording}
            idleLabel="Tap to record the client's new request"
          />
          <WaveformDisplay audioLevel={audioLevel} isRecording={isRecording} />
          <div className="max-w-md font-mono text-[11px] text-ink-muted bg-canvas rounded-sm px-3.5 py-2 border border-subtle">
            TIP: Describe any new features, timeline shifts, or additions requested.
          </div>
          <button
            type="button"
            onClick={() => setStep('review')}
            className="tactile-press inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-ink-muted hover:text-ink-primary px-3 py-1.5 rounded-sm border border-transparent hover:border-subtle transition-colors cursor-pointer"
          >
            <Keyboard className="w-3.5 h-3.5" /> Type the new request instead
          </button>
        </Card>
      )}

      {step === 'review' && (
        <>
          <TranscriptEditor
            value={requestText}
            onChange={setRequestText}
            language={project?.language}
            isDemo={isDemo}
            onConfirm={handleAnalyze}
            onReRecord={() => {
              resetRecording()
              setStep('record')
            }}
            confirmLabel="Compare Against Approved Scope"
            loading={analyzing}
          />
          {analyzing && (
            <Card>
              <LoadingSpinner label="Comparing request against approved baseline..." />
            </Card>
          )}
        </>
      )}

      {step === 'result' && changeResult && (
        <div className="space-y-6">
          <ChangeAnalysis change={changeResult} approvedScope={approvedScope} />
          <ChangeRequestCard
            change={changeResult}
            onApprove={handleApproveChange}
            onReject={handleRejectChange}
            onDefer={handleDeferChange}
            loading={actionLoading}
          />
        </div>
      )}
    </div>
  )
}
