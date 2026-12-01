import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Keyboard, ArrowLeft } from 'lucide-react'
import { useApp } from '../contexts/AppContext.jsx'
import { useAudioRecorder } from '../hooks/useAudioRecorder.js'
import { createProject } from '../api/projects.js'
import { sendMessage, transcribeAudio } from '../api/conversations.js'
import { LanguageSelector } from '../components/common/LanguageSelector.jsx'
import { MicrophoneButton } from '../components/voice/MicrophoneButton.jsx'
import { WaveformDisplay } from '../components/voice/WaveformDisplay.jsx'
import { TranscriptEditor } from '../components/voice/TranscriptEditor.jsx'
import { Card } from '../components/common/Card.jsx'
import { LoadingSpinner } from '../components/common/LoadingSpinner.jsx'

export default function NewProject() {
  const navigate = useNavigate()
  const { language: defaultLang } = useApp()

  const [projectName, setProjectName] = useState('')
  const [language, setLanguage] = useState(defaultLang || 'en-IN')
  const [step, setStep] = useState('record') // 'record' | 'review'
  const [transcript, setTranscript] = useState('')
  const [detectedLang, setDetectedLang] = useState(null)
  const [isDemoTranscript, setIsDemoTranscript] = useState(false)
  const [demoNotice, setDemoNotice] = useState(null)
  const [processingAudio, setProcessingAudio] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [criticalConfirmed, setCriticalConfirmed] = useState(false)
  const [error, setError] = useState(null)

  const criticalMatches = (transcript.match(/(?:₹|rs\.?|inr|rupees|\$|usd|lakhs?|crores?)\s*[\d,.]+|\b\d+\s*(?:days?|weeks?|months?|skus?|users?|pages?)\b/gi) || [])
    .map((m) => m.trim())
    .filter((v, i, arr) => arr.indexOf(v) === i)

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

  useEffect(() => {
    if (!audioBlob || isRecording) return
    let cancelled = false

    const process = async () => {
      setProcessingAudio(true)
      setError(null)
      const { data, error: err } = await transcribeAudio(audioBlob, language)
      if (cancelled) return
      setProcessingAudio(false)

      if (err) {
        setError(typeof err === 'string' ? err : err.message || 'Transcription failed')
        setStep('review')
        return
      }

      setTranscript(data?.text || '')
      setDetectedLang(data?.language || language)
      setIsDemoTranscript(Boolean(data?.demo))
      setDemoNotice(data?.notice || null)
      setStep('review')
    }

    process()
    return () => { cancelled = true }
  }, [audioBlob, isRecording, language])

  const handleConfirmTranscript = async () => {
    if (!transcript.trim()) return
    if (criticalMatches.length > 0 && !criticalConfirmed) {
      setError('Please confirm the detected budget, deadline, or quantity values before analyzing.')
      return
    }
    setSubmitting(true)
    setError(null)

    try {
      const { data: projData, error: projErr } = await createProject({
        name: projectName.trim() || 'Untitled Project',
        language: detectedLang || language,
      })

      if (projErr || !projData?.project) {
        throw new Error(typeof projErr === 'string' ? projErr : projErr?.message || 'Failed to create project')
      }

      const projectId = projData.project.id
      const { error: msgErr } = await sendMessage(projectId, {
        message: transcript.trim(),
        language: detectedLang || language,
      })

      if (msgErr) {
        throw new Error(typeof msgErr === 'string' ? msgErr : msgErr?.message || 'Failed to analyze transcript')
      }

      navigate(`/projects/${projectId}?tab=conversation`)
    } catch (err) {
      setError(err.message)
      setSubmitting(false)
    }
  }

  const handleReRecord = () => {
    resetRecording()
    setTranscript('')
    setIsDemoTranscript(false)
    setDemoNotice(null)
    setStep('record')
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6 animate-fade-in">
      <div className="flex items-center justify-between pb-4 border-b border-subtle">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-ink-muted hover:text-ink-primary cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Projects
        </button>
        <LanguageSelector value={language} onChange={setLanguage} />
      </div>

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-widest text-ink-muted">
            01 / VOICE INTAKE STUDIO
          </p>
          <h1 className="font-editorial text-4xl text-ink-primary mt-1">
            New Voice Brief
          </h1>
          <p className="text-sm text-ink-muted mt-1">
            Describe what your client asked for — in English, Kannada, Hindi, or mixed code-switching.
          </p>
        </div>

        <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider shrink-0">
          <span className={step === 'record' ? 'text-ink-primary font-semibold' : 'text-ink-muted'}>
            01. Record
          </span>
          <span className="text-ink-muted">/</span>
          <span className={step === 'review' ? 'text-ink-primary font-semibold' : 'text-ink-muted'}>
            02. Verify
          </span>
        </div>
      </div>

      <Card className="space-y-2" padding="p-4">
        <label className="block font-mono text-[11px] uppercase tracking-widest text-ink-muted">
          Project Title (optional — inferred if left blank)
        </label>
        <input
          type="text"
          value={projectName}
          onChange={(e) => setProjectName(e.target.value)}
          placeholder="e.g. Kaveri Crafts B2B Wholesale Portal"
          className="w-full rounded-sm border border-subtle bg-canvas px-3 py-2 text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-accent focus:bg-elevated transition-colors"
        />
      </Card>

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
            idleLabel="Tap the microphone and summarize your client's requirements"
          />

          <WaveformDisplay audioLevel={audioLevel} isRecording={isRecording} />

          <div className="max-w-md font-mono text-[11px] text-ink-muted bg-canvas rounded-sm px-3.5 py-2 border border-subtle">
            TIP: Mention goals, core modules, target platform, budget, and timeline.
          </div>

          <button
            type="button"
            onClick={() => setStep('review')}
            className="tactile-press inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-wider text-ink-muted hover:text-ink-primary px-3 py-1.5 rounded-sm border border-transparent hover:border-subtle transition-colors cursor-pointer"
          >
            <Keyboard className="w-3.5 h-3.5" /> Type requirements instead
          </button>
        </Card>
      )}

      {demoNotice && step === 'review' && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-sm p-3.5 text-sm text-[var(--status-warning)]">
          {demoNotice}
        </div>
      )}

      {step === 'review' && (
        <>
          <TranscriptEditor
            value={transcript}
            onChange={(val) => {
              setTranscript(val)
              setCriticalConfirmed(false)
            }}
            language={detectedLang || language}
            isDemo={isDemoTranscript}
            onConfirm={handleConfirmTranscript}
            onReRecord={handleReRecord}
            loading={submitting}
          />
          {criticalMatches.length > 0 && (
            <Card className="bg-surface/60 border-subtle" padding="p-4">
              <label className="flex items-start gap-2.5 text-xs text-ink-primary cursor-pointer">
                <input
                  type="checkbox"
                  checked={criticalConfirmed}
                  onChange={(e) => setCriticalConfirmed(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-accent"
                />
                <span>
                  <strong className="font-mono uppercase tracking-wider text-[11px] text-[var(--status-warning)] mr-1.5">
                    Verify Critical Values:
                  </strong>
                  Detected <span className="font-mono">{criticalMatches.join(', ')}</span>. Confirm these numbers are accurate before AI extraction.
                </span>
              </label>
            </Card>
          )}
          {submitting && (
            <Card>
              <LoadingSpinner label="Extracting requirements & opening clarification..." />
            </Card>
          )}
        </>
      )}
    </div>
  )
}
