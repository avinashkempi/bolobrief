import { useCallback, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { useApp } from '../contexts/AppContext.jsx'
import { useVoiceIntake } from '../hooks/useVoiceIntake.js'
import { createProject } from '../api/projects.js'
import { sendMessage } from '../api/conversations.js'
import { LanguageSelector } from '../components/common/LanguageSelector.jsx'
import { VoiceCapture } from '../components/voice/VoiceCapture.jsx'
import { Button } from '../components/common/Button.jsx'

export default function NewProject() {
  const navigate = useNavigate()
  const { language: defaultLanguage } = useApp()
  const projectId = useRef(null)
  const [name, setName] = useState('')
  const [language, setLanguage] = useState(defaultLanguage || 'en-IN')
  const [transcript, setTranscript] = useState('')
  const [source, setSource] = useState(null)
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const onTranscript = useCallback((data) => {
    setSource(data)
    setTranscript(data.text)
    setConfirmed(false)
  }, [])
  const voice = useVoiceIntake(language, 'initial', onTranscript)
  const critical = [...new Set(transcript.match(/(?:₹|rs\.?|inr|rupees|\$|usd|lakhs?|crores?)\s*[\d,.]+|\b\d+\s*(?:days?|weeks?|months?|skus?|users?|pages?)\b/gi) || [])]

  async function submit(event) {
    event.preventDefault()
    if (busy || !transcript.trim() || (critical.length > 0 && !confirmed)) return
    setBusy(true)
    setError('')
    try {
      if (!projectId.current) {
        const { data, error } = await createProject({ name: name.trim() || 'Untitled Project', language: source?.language || language })
        if (error) throw new Error(error.message || error)
        projectId.current = data.project.id
      }
      const { error } = await sendMessage(projectId.current, {
        message: transcript.trim(),
        language: source?.language || language,
        original_transcript: source?.text,
        transcript_demo: Boolean(source?.demo),
      })
      if (error) throw new Error(error.message || error)
      navigate(`/projects/${projectId.current}?tab=conversation`)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <div className="max-w-3xl space-y-7 animate-fade-in">
      <Link to="/" className="inline-flex items-center gap-2 text-sm text-ink-muted hover:text-ink-primary"><ArrowLeft size={15} /> All tasks</Link>
      <header className="border-b border-subtle pb-5">
        <h1 className="page-title">Review a client brief</h1>
        <p className="text-sm text-ink-muted mt-2">Capture what the client asked for and clarify what still needs a decision.</p>
        <Link to="/projects" className="inline-flex items-center gap-2 text-sm underline underline-offset-4 mt-3">
          Check a change on an existing project <ArrowRight size={14} />
        </Link>
      </header>
      <form onSubmit={submit} className="panel space-y-5 p-4 sm:p-6">
        <label className="block text-sm font-medium">Project title <span className="text-ink-muted font-normal">(optional)</span>
          <input className="workspace-field mt-2" value={name} disabled={busy || Boolean(projectId.current)} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="flex flex-wrap justify-between items-center gap-3">
          <h2 className="section-title">What did the client ask for?</h2>
          <LanguageSelector value={language} onChange={setLanguage} />
        </div>
        {!busy && <VoiceCapture voice={voice} label="Record the client brief" />}
        <label className="block text-sm font-medium">Brief or corrected transcript
          <textarea className="workspace-field mt-2" rows={6} value={transcript} disabled={busy || voice.processing || voice.isRecording}
            onChange={(e) => { setTranscript(e.target.value); setConfirmed(false); if (!e.target.value) setSource(null) }} />
        </label>
        {source?.demo && <p className="text-sm text-[var(--status-warning)]">Demo transcript. Review or clear the sample before continuing.</p>}
        {critical.length > 0 && (
          <label className="flex gap-2 text-sm items-start">
            <input type="checkbox" className="mt-1" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
            <span>I checked these values in the brief: {critical.join(' · ')}</span>
          </label>
        )}
        {error && <p role="alert" className="text-sm text-[var(--status-danger)]">{error}</p>}
        <Button type="submit" disabled={busy || voice.processing || voice.isRecording || !transcript.trim() || (critical.length > 0 && !confirmed)}>
          {busy ? 'Reviewing brief…' : 'Confirm and review brief'} <ArrowRight size={16} />
        </Button>
      </form>
    </div>
  )
}
