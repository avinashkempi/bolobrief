import { Volume2, RotateCcw, Loader2, AlertCircle } from 'lucide-react'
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

    // Auto mode: use browser Indian-language voice immediately if available,
    // otherwise fall back to backend Indian-language TTS service.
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
      // Fallback to browser SpeechSynthesis if backend TTS is offline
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
        className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1 rounded-md transition-colors cursor-pointer disabled:opacity-50"
      >
        {loading ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : audioUrl ? (
          <RotateCcw className="w-3.5 h-3.5" />
        ) : (
          <Volume2 className="w-3.5 h-3.5" />
        )}
        {loading ? 'Generating audio...' : playing ? 'Playing...' : audioUrl ? 'Replay' : 'Listen'}
      </button>

      {error && (
        <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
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
