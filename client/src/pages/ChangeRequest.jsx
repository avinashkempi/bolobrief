import { useState, useEffect, useCallback } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Keyboard } from 'lucide-react'
import { getProject } from '../api/projects.js'
import { analyzeChange, approveChange, rejectChange, deferChange } from '../api/changes.js'
import { useVoiceIntake } from '../hooks/useVoiceIntake.js'
import { MicrophoneButton } from '../components/voice/MicrophoneButton.jsx'
import { WaveformDisplay } from '../components/voice/WaveformDisplay.jsx'
import { TranscriptEditor } from '../components/voice/TranscriptEditor.jsx'
import { ChangeAnalysis } from '../components/changes/ChangeAnalysis.jsx'
import { ChangeRequestCard } from '../components/changes/ChangeRequestCard.jsx'
import { Button } from '../components/common/Button.jsx'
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
  const [analyzing, setAnalyzing] = useState(false)
  const [actionLoading, setActionLoading] = useState(false)
  const [changeResult, setChangeResult] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)

  const onTranscript = useCallback((data) => {
    setRequestText(data.text)
    setIsDemo(Boolean(data.demo))
    setStep('review')
  }, [])
  const { isRecording, startRecording, stopRecording, resetRecording, duration, audioLevel, processing: processingAudio, error: micError } =
    useVoiceIntake(project?.language || 'en-IN', 'change_request', onTranscript)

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

  const handleAnalyze = async () => {
    if (!requestText.trim()) return
    setAnalyzing(true)
    setError(null)
    const { data, error: err } = await analyzeChange(id, {
      description: requestText.trim(),
      transcript_demo: isDemo,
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
        <h1 className="page-title mt-1">
          New Client Request
        </h1>
        <p className="text-sm text-ink-muted mt-1">
          Speak or paste the client&apos;s new ask. Spot the Gap will compare it against your locked v{approvedScope?.version || 1} baseline.
        </p>
      </div>

      {(error || micError) && (
        <div role="alert" className="panel border-l-2 border-l-[var(--status-danger)] p-3.5 text-sm text-[var(--status-danger)]">
          {error || micError}
        </div>
      )}

      {step === 'record' && (
        <Card className="space-y-4">
          <h2 className="section-title">Capture the new request</h2>
          <Button onClick={() => setStep('review')} disabled={isRecording || processingAudio}>
            <Keyboard className="size-4" /> Type the new request
          </Button>
          <div className="panel panel-muted flex flex-wrap items-center gap-3 px-3 py-2.5">
            <MicrophoneButton
              inline
              size="md"
              state={processingAudio ? 'processing' : isRecording ? 'recording' : 'idle'}
              duration={duration}
              onStart={startRecording}
              onStop={stopRecording}
              idleLabel="Record the client’s new request"
            />
            {isRecording && <WaveformDisplay audioLevel={audioLevel} isRecording />}
          </div>
        </Card>
      )}

      {step === 'review' && (
        <>
          <TranscriptEditor
            value={requestText}
            onChange={(value) => { setRequestText(value); if (!value) setIsDemo(false) }}
            language={project?.language}
            isDemo={isDemo}
            onConfirm={handleAnalyze}
            onReRecord={() => {
              resetRecording()
              setRequestText('')
              setIsDemo(false)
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
