import { useState, useEffect } from 'react'
import { Trash2, RefreshCw, Upload } from 'lucide-react'
import { useApp } from '../contexts/AppContext.jsx'
import { clearAllData, uploadVoiceReference } from '../api/settings.js'
import { LanguageSelector } from '../components/common/LanguageSelector.jsx'
import { Card } from '../components/common/Card.jsx'
import { Button } from '../components/common/Button.jsx'
import { findBrowserVoice, waitForBrowserVoices } from '../utils/voiceSupport.js'

export default function Settings() {
  const {
    language,
    setLanguage,
    ttsProvider,
    setTtsProvider,
    serviceStatus,
    serviceDetails,
    refreshStatus,
  } = useApp()

  const [voiceConsent, setVoiceConsent] = useState(false)
  const [voiceFile, setVoiceFile] = useState(null)
  const [voiceTranscript, setVoiceTranscript] = useState('')
  const [uploadingVoice, setUploadingVoice] = useState(false)
  const [voiceMsg, setVoiceMsg] = useState('')
  const [clearing, setClearing] = useState(false)
  const [clearedMsg, setClearedMsg] = useState('')
  const [browserVoiceName, setBrowserVoiceName] = useState(null)

  useEffect(() => {
    let active = true
    waitForBrowserVoices().then((voices) => {
      if (!active) return
      const match = findBrowserVoice(language, voices)
      setBrowserVoiceName(match ? `${match.name} (${match.lang})` : null)
    })
    return () => { active = false }
  }, [language])

  const handleUploadVoice = async (e) => {
    e.preventDefault()
    if (!voiceConsent || !voiceFile || !voiceTranscript.trim()) return
    setUploadingVoice(true)
    setVoiceMsg('')
    const { error } = await uploadVoiceReference(voiceFile, voiceTranscript.trim(), voiceConsent)
    setUploadingVoice(false)
    setVoiceMsg(error ? (typeof error === 'string' ? error : error.message) : 'Reference voice saved locally.')
  }

  const handleClearData = async () => {
    if (!window.confirm('Delete all local projects, transcripts, scopes, change requests and renovation reviews? This cannot be undone.')) {
      return
    }
    setClearing(true)
    const { error } = await clearAllData()
    setClearing(false)
    setClearedMsg(error ? (error.message || error) : 'Local projects and renovation reviews have been deleted.')
  }

  return (
    <div className="max-w-3xl space-y-6 animate-fade-in">
      <div className="pb-5 border-b border-subtle">
        <p className="font-mono text-[11px] uppercase tracking-widest text-ink-muted">
          CONFIGURATION
        </p>
        <h1 className="font-editorial text-4xl text-ink-primary mt-1">
          Settings &amp; Voice Engine
        </h1>
        <p className="text-sm text-ink-muted mt-1">
          Configure your hosted AI provider, speech services, and privacy controls.
        </p>
      </div>

      {/* Service Status */}
      <Card className="space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-subtle">
          <h2 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-primary">
            Hosted AI &amp; Speech Services
          </h2>
          <Button variant="secondary" size="sm" onClick={refreshStatus}>
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 border border-subtle rounded-sm divide-y sm:divide-y-0 sm:divide-x divide-subtle text-xs">
          <StatusItem
            name={`LLM (${serviceDetails?.llm?.model || 'hosted'})`}
            ok={serviceStatus.llm}
            mode={serviceDetails?.llm?.mode}
          />
          <StatusItem
            name={`STT (${serviceDetails?.stt?.model || 'faster-whisper'})`}
            ok={serviceStatus.stt}
            mode={serviceDetails?.stt?.mode}
          />
          <StatusItem
            name={`TTS (${serviceDetails?.tts?.model || 'edge-tts / DhVaani'})`}
            ok={serviceStatus.tts}
            mode={serviceDetails?.tts?.mode}
          />
        </div>
      </Card>

      {/* Language & Voice */}
      <Card className="space-y-5">
        <h2 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-primary pb-3 border-b border-subtle">
          Language &amp; Speech Preferences
        </h2>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-ink-primary">Preferred Language</p>
            <p className="text-xs text-ink-muted">AI follow-up questions and voice responses will use this language.</p>
          </div>
          <LanguageSelector value={language} onChange={setLanguage} />
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-subtle">
          <div>
            <p className="text-sm font-medium text-ink-primary">Text-to-Speech Provider</p>
            <p className="text-xs text-ink-muted">
              {browserVoiceName
                ? `Browser voice ready for ${language}: ${browserVoiceName}.`
                : `No native browser voice found for ${language}; Auto mode uses the Indian TTS backend.`}
            </p>
          </div>
          <select
            value={ttsProvider}
            onChange={(e) => setTtsProvider(e.target.value)}
            className="bg-canvas border border-subtle rounded-sm px-3 py-1.5 text-xs font-medium text-ink-primary focus:outline-none focus:border-accent"
          >
            <option value="auto" className="bg-elevated text-ink-primary">Auto (Browser First, Indian TTS Fallback)</option>
            <option value="browser" className="bg-elevated text-ink-primary">Browser Only (Web Speech)</option>
            <option value="dhvaani" className="bg-elevated text-ink-primary">Backend Indian TTS (Edge / DhVaani)</option>
            <option value="none" className="bg-elevated text-ink-primary">Text Only (Disabled)</option>
          </select>
        </div>

        <div className="pt-4 border-t border-subtle space-y-3">
          <label className="flex items-start gap-2.5 text-sm text-ink-primary cursor-pointer">
            <input
              type="checkbox"
              checked={voiceConsent}
              onChange={(e) => setVoiceConsent(e.target.checked)}
              className="mt-1 w-4 h-4 accent-accent"
            />
            <span>
              <strong>Voice Cloning Consent:</strong> I explicitly consent to using my 3–10 second reference recording for DhVaani 0.5 voice synthesis. No audio is sent to cloud APIs.
            </span>
          </label>

          <form onSubmit={handleUploadVoice} className="bg-canvas border border-subtle rounded-sm p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-widest text-ink-muted mb-1">
                  Reference Audio (3–10s WAV)
                </label>
                <input
                  type="file"
                  accept="audio/*"
                  onChange={(e) => setVoiceFile(e.target.files?.[0] || null)}
                  className="text-xs text-ink-muted w-full"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-widest text-ink-muted mb-1">
                  Exact Matching Transcript
                </label>
                <input
                  type="text"
                  value={voiceTranscript}
                  onChange={(e) => setVoiceTranscript(e.target.value)}
                  placeholder="Exact text spoken in the reference clip"
                  className="w-full rounded-sm border border-subtle bg-elevated px-2.5 py-1.5 text-xs text-ink-primary focus:outline-none focus:border-accent"
                />
              </div>
            </div>
            <div className="flex items-center justify-between gap-2">
              {voiceMsg ? <span className="font-mono text-xs text-accent-ink">{voiceMsg}</span> : <span />}
              <Button type="submit" size="sm" variant="secondary" disabled={!voiceConsent || !voiceFile || !voiceTranscript.trim() || uploadingVoice}>
                <Upload className="w-3.5 h-3.5" /> {uploadingVoice ? 'Saving...' : 'Save Reference Voice'}
              </Button>
            </div>
          </form>
        </div>
      </Card>

      {/* Privacy & Data Management */}
      <Card className="space-y-3 border-rose-500/30">
        <h2 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-[var(--status-danger)]">
          Privacy &amp; Local Data
        </h2>
        <p className="text-xs text-ink-muted">
          All SQLite data is stored locally. You can permanently clear all projects and scope history at any time.
        </p>
        {clearedMsg && <p className="font-mono text-xs text-[var(--status-success)]">{clearedMsg}</p>}
        <Button variant="danger" size="sm" onClick={handleClearData} disabled={clearing}>
          <Trash2 className="w-3.5 h-3.5" /> {clearing ? 'Deleting...' : 'Delete All Local Project Data'}
        </Button>
      </Card>
    </div>
  )
}

function StatusItem({ name, ok, mode }) {
  const label =
    mode === 'external' ? 'CLOUD'
      : mode === 'local' ? 'LOCAL'
        : mode === 'demo' ? 'DEMO'
          : mode === 'browser-fallback' ? 'FALLBACK'
            : ok ? 'ONLINE' : 'STANDBY'
  return (
    <div className="flex items-center justify-between p-3.5 bg-canvas gap-2">
      <span className="font-medium text-ink-primary truncate">{name}</span>
      <span className={`font-mono text-[11px] inline-flex items-center gap-1.5 shrink-0 ${ok ? 'text-[var(--status-success)]' : 'text-ink-muted'}`}>
        <span className={`w-1.5 h-1.5 rounded-full ${ok ? 'bg-[var(--status-success)]' : 'bg-[var(--status-warning)]'}`} />
        {label}
      </span>
    </div>
  )
}
