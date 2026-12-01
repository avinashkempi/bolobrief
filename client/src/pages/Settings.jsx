import { useState, useEffect } from 'react'
import { Trash2, RefreshCw, CheckCircle2, XCircle, Upload } from 'lucide-react'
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
    demoMode,
    toggleDemoMode,
    serviceStatus,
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
    if (!window.confirm('Delete ALL local projects, transcripts, scopes, and change requests? This cannot be undone.')) {
      return
    }
    setClearing(true)
    await clearAllData()
    setClearing(false)
    setClearedMsg('All local project data has been deleted.')
  }

  return (
    <div className="max-w-3xl space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Settings &amp; Voice Configuration</h1>
        <p className="text-sm text-slate-500 mt-1">
          Configure your preferred language, local AI/speech models, and privacy controls.
        </p>
      </div>

      {/* Service Status */}
      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Local AI &amp; Speech Services</h2>
          <Button variant="secondary" size="sm" onClick={refreshStatus}>
            <RefreshCw className="w-3.5 h-3.5" /> Refresh Status
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
          <StatusItem name="LLM Engine (Groq / Ollama)" ok={serviceStatus.ollama} />
          <StatusItem name="Speech-to-Text (Groq / SraVaani)" ok={serviceStatus.stt} />
          <StatusItem name="DhVaani 0.5 (TTS)" ok={serviceStatus.tts} />
        </div>
      </Card>

      {/* Language & Voice */}
      <Card className="space-y-4">
        <h2 className="text-sm font-semibold text-slate-900">Language &amp; Speech Preferences</h2>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <p className="text-sm font-medium text-slate-800">Preferred Language</p>
            <p className="text-xs text-slate-500">AI follow-up questions and voice responses will use this language.</p>
          </div>
          <LanguageSelector value={language} onChange={setLanguage} />
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-3 border-t border-slate-100">
          <div>
            <p className="text-sm font-medium text-slate-800">Text-to-Speech Provider</p>
            <p className="text-xs text-slate-500">
              {browserVoiceName
                ? `Browser voice ready for ${language}: ${browserVoiceName}. Falls back to Indian TTS backend if needed.`
                : `No native browser voice found for ${language}; Auto mode will use the Indian TTS backend.`}
            </p>
          </div>
          <select
            value={ttsProvider}
            onChange={(e) => setTtsProvider(e.target.value)}
            className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-sm text-slate-700"
          >
            <option value="auto">Auto (Browser First, Indian TTS Fallback)</option>
            <option value="browser">Browser Only (Web Speech)</option>
            <option value="dhvaani">Backend Indian TTS (Edge / DhVaani)</option>
            <option value="none">Text Only (Disabled)</option>
          </select>
        </div>

        <div className="pt-3 border-t border-slate-100 space-y-3">
          <label className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={voiceConsent}
              onChange={(e) => setVoiceConsent(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-indigo-600"
            />
            <span>
              <strong>Voice Cloning Consent:</strong> I explicitly consent to using my 3–10 second reference recording for DhVaani 0.5 voice synthesis. No audio is ever sent to cloud APIs.
            </span>
          </label>

          <form onSubmit={handleUploadVoice} className="bg-slate-50 border border-slate-200/70 rounded-lg p-3.5 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Reference Audio (3–10s WAV)</label>
                <input
                  type="file"
                  accept="audio/*"
                  onChange={(e) => setVoiceFile(e.target.files?.[0] || null)}
                  className="text-xs text-slate-600 w-full"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Exact Matching Transcript</label>
                <input
                  type="text"
                  value={voiceTranscript}
                  onChange={(e) => setVoiceTranscript(e.target.value)}
                  placeholder="Exact text spoken in the reference clip"
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>
            <div className="flex items-center justify-between gap-2">
              {voiceMsg ? <span className="text-xs text-indigo-700 font-medium">{voiceMsg}</span> : <span />}
              <Button type="submit" size="sm" variant="secondary" disabled={!voiceConsent || !voiceFile || !voiceTranscript.trim() || uploadingVoice}>
                <Upload className="w-3.5 h-3.5" /> {uploadingVoice ? 'Saving...' : 'Save Reference Voice'}
              </Button>
            </div>
          </form>
        </div>
      </Card>

      {/* Privacy & Data Management */}
      <Card className="space-y-3 border-rose-200/70">
        <h2 className="text-sm font-semibold text-rose-800">Privacy &amp; Local Data</h2>
        <p className="text-xs text-slate-600">
          All SQLite data is stored locally. You can permanently clear all projects and scope history at any time.
        </p>
        {clearedMsg && <p className="text-xs font-medium text-emerald-700">{clearedMsg}</p>}
        <Button variant="danger" size="sm" onClick={handleClearData} disabled={clearing}>
          <Trash2 className="w-3.5 h-3.5" /> {clearing ? 'Deleting...' : 'Delete All Local Project Data'}
        </Button>
      </Card>
    </div>
  )
}

function StatusItem({ name, ok }) {
  return (
    <div className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-200/70">
      <span className="font-medium text-slate-700 text-xs">{name}</span>
      {ok ? (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
          <CheckCircle2 className="w-3.5 h-3.5" /> Online
        </span>
      ) : (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-400">
          <XCircle className="w-3.5 h-3.5" /> Offline
        </span>
      )}
    </div>
  )
}
