import { useState, useEffect, useCallback } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Keyboard } from 'lucide-react'
import { getProject } from '../api/projects.js'
import { transcribeAudio } from '../api/conversations.js'
import { analyzeChange, approveChange, rejectChange } from '../api/changes.js'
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
      const approved = (data.scope_versions || []).find((s) => s.status === 'approved') || data.scope_versions?.[0]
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

  if (loading) return <LoadingSpinner label="Loading project baseline..." />

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <Link to={`/projects/${id}`} className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-900">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to {project?.name}
        </Link>
        <h1 className="text-2xl font-bold text-slate-900 mt-1">New Client Request (Scope Creep Check)</h1>
        <p className="text-sm text-slate-500 mt-1">
          Speak or paste the client&apos;s new ask. BoloBrief will compare it against your approved scope baseline.
        </p>
      </div>

      {(error || micError) && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 text-sm text-rose-700">
          {error || micError}
        </div>
      )}

      {step === 'record' && (
        <Card className="py-10 flex flex-col items-center justify-center space-y-6 text-center">
          <MicrophoneButton
            state={processingAudio ? 'processing' : isRecording ? 'recording' : 'idle'}
            duration={duration}
            onStart={startRecording}
            onStop={stopRecording}
            idleLabel="Tap to record the client's new request"
          />
          <WaveformDisplay audioLevel={audioLevel} isRecording={isRecording} />
          <div className="max-w-md text-xs text-slate-400 bg-slate-50 rounded-lg px-4 py-2.5 border border-slate-100">
            Tip: Describe any new features, timeline changes, or additions the client asked for.
          </div>
          <button
            type="button"
            onClick={() => setStep('review')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-indigo-600 cursor-pointer"
          >
            <Keyboard className="w-3.5 h-3.5" /> Or type the new request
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
              <LoadingSpinner label="Comparing request against approved scope baseline..." />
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
            loading={actionLoading}
          />
        </div>
      )}
    </div>
  )
}
