import { Volume2, RotateCcw, AlertCircle } from 'lucide-react'
import { useState, useRef, useEffect } from 'react'
import { synthesizeSpeech } from '../../api/settings.js'
import { useApp } from '../../contexts/AppContext.jsx'
import { findBrowserVoice, waitForBrowserVoices } from '../../utils/voiceSupport.js'

export function AudioPlayer({ text, language = 'en-IN' }) {
  const { ttsProvider } = useApp()
  const [loading, setLoading] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [audioUrl, setAudioUrl] = useState(null)
  const [error, setError] = useState(null)
  const audioRef = useRef(null)

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel()
      }
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl)
      }
    }
  }, [audioUrl])

  if (ttsProvider === 'none') return null

  const playBrowserSpeech = async (requireLanguageMatch = false) => {
    if (!('speechSynthesis' in window)) {
      return false
    }

    const voices = await waitForBrowserVoices()
    const matchedVoice = findBrowserVoice(language, voices)
    if (requireLanguageMatch && !matchedVoice) {
      return false
    }

    window.speechSynthesis.cancel()
    const utter = new SpeechSynthesisUtterance(text)
    utter.lang = language === 'auto' ? 'en-IN' : language
    if (matchedVoice) {
      utter.voice = matchedVoice
      utter.lang = matchedVoice.lang
    }
    utter.onstart = () => setPlaying(true)
    utter.onend = () => setPlaying(false)
    utter.onerror = () => setPlaying(false)
    window.speechSynthesis.speak(utter)
    return true
  }

  const handlePlay = async () => {
    setError(null)

    if (ttsProvider === 'browser') {
      const ok = await playBrowserSpeech(false)
      if (!ok) setError('Browser TTS unsupported')
      return
    }

    if (ttsProvider === 'auto') {
      const playedInBrowser = await playBrowserSpeech(true)
      if (playedInBrowser) return
    }

    if (audioUrl && audioRef.current) {
      audioRef.current.currentTime = 0
      audioRef.current.play()
      setPlaying(true)
      return
    }

    setLoading(true)
    const { data, error: err } = await synthesizeSpeech(text, language)
    setLoading(false)

    if (err || !(data instanceof Blob)) {
      const ok = await playBrowserSpeech(false)
      if (!ok) {
        setError('TTS offline')
      }
      return
    }

    const url = URL.createObjectURL(data)
    setAudioUrl(url)
    setTimeout(() => {
      if (audioRef.current) {
        audioRef.current.play()
        setPlaying(true)
      }
    }, 50)
  }

  return (
    <div className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={handlePlay}
        disabled={loading}
        className={`tactile-press inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider px-2.5 py-1 rounded-sm border transition-colors cursor-pointer disabled:opacity-50 ${
          playing
            ? 'text-accent-ink bg-accent/10 border-accent/40'
            : 'text-ink-muted hover:text-ink-primary bg-canvas hover:bg-surface border-subtle'
        }`}
      >
        {loading ? (
          <span className="w-2.5 h-2.5 bg-accent animate-pulse" />
        ) : playing ? (
          <span className="inline-flex items-end gap-0.5 h-3 px-0.5" aria-hidden="true">
            <span className="w-[2px] h-2.5 bg-accent eq-bar" />
            <span className="w-[2px] h-3 bg-accent eq-bar" />
            <span className="w-[2px] h-2 bg-accent eq-bar" />
            <span className="w-[2px] h-2.5 bg-accent eq-bar" />
          </span>
        ) : audioUrl ? (
          <RotateCcw className="w-3 h-3" />
        ) : (
          <Volume2 className="w-3 h-3" />
        )}
        <span>
          {loading ? 'Synthesizing' : playing ? 'Speaking' : audioUrl ? 'Replay' : 'Listen'}
        </span>
      </button>

      {error && (
        <span className="inline-flex items-center gap-1 font-mono text-[11px] text-ink-muted">
          <AlertCircle className="w-3 h-3" /> {error}
        </span>
      )}

      {audioUrl && (
        <audio
          ref={audioRef}
          src={audioUrl}
          onEnded={() => setPlaying(false)}
          onPause={() => setPlaying(false)}
          className="hidden"
        />
      )}
    </div>
  )
}
