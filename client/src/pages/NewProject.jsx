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
  const [error, setError] = useState(null)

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
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Projects
        </button>
        <LanguageSelector value={language} onChange={setLanguage} />
      </div>

      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">New Voice Brief</h1>
        <p className="text-sm text-slate-500 mt-1">
          Describe what your client asked for — in English, Kannada, Hindi, or mixed code-switching.
        </p>
      </div>

      <Card className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1.5">
            Project Name (optional — AI can infer this from your speech)
          </label>
          <input
            type="text"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            placeholder="e.g. Client Website Redesign"
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
          />
        </div>
      </Card>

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
            idleLabel="Tap the microphone and describe your client's requirements"
          />

          <WaveformDisplay audioLevel={audioLevel} isRecording={isRecording} />

          <div className="max-w-md text-xs text-slate-400 bg-slate-50 rounded-lg px-4 py-2.5 border border-slate-100">
            Tip: Mention the client&apos;s goals, core features, target platform, budget, and timeline.
          </div>

          <button
            type="button"
            onClick={() => setStep('review')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-indigo-600 cursor-pointer"
          >
            <Keyboard className="w-3.5 h-3.5" /> Or type your requirements instead
          </button>
        </Card>
      )}

      {demoNotice && step === 'review' && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-800">
          {demoNotice}
        </div>
      )}

      {step === 'review' && (
        <>
          <TranscriptEditor
            value={transcript}
            onChange={setTranscript}
            language={detectedLang || language}
            isDemo={isDemoTranscript}
            onConfirm={handleConfirmTranscript}
            onReRecord={handleReRecord}
            loading={submitting}
          />
          {submitting && (
            <Card>
              <LoadingSpinner label="Analyzing requirements and extracting project structure..." />
            </Card>
          )}
        </>
      )}
    </div>
  )
}
