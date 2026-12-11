import { useCallback, useState } from 'react'
import { Send, FileText } from 'lucide-react'
import { useVoiceIntake } from '../../hooks/useVoiceIntake.js'
import { MicrophoneButton } from '../voice/MicrophoneButton.jsx'
import { AudioPlayer } from '../voice/AudioPlayer.jsx'
import { Button } from '../common/Button.jsx'

export function ConversationView({
  messages = [],
  language = 'en-IN',
  onSendMessage,
  onGenerateScope,
  sending = false,
  generatingScope = false,
}) {
  const [inputText, setInputText] = useState('')
  const [source, setSource] = useState(null)
  const acceptTranscript = useCallback((data) => {
    setSource(data)
    setInputText((previous) => previous ? `${previous} ${data.text}` : data.text)
  }, [])
  const voice = useVoiceIntake(language, 'clarification', acceptTranscript)
  const transcribing = voice.processing

  const handleSendText = async (e) => {
    e?.preventDefault()
    if (!inputText.trim() || sending) return
    const text = inputText.trim()
    const saved = await onSendMessage(text, source)
    if (saved) {
      setInputText('')
      setSource(null)
    }
  }

  return (
    <div className="relative flex flex-col bg-elevated border border-subtle rounded-sm overflow-hidden">
      {(sending || generatingScope || transcribing) && (
        <div className="absolute top-0 inset-x-0 h-[2px] bg-subtle overflow-hidden z-20">
          <div className="w-1/2 h-full bg-accent api-beam" />
        </div>
      )}

      <div className="px-5 py-4 border-b border-subtle flex flex-wrap items-center justify-between gap-3 bg-surface/70">
        <div>
          <h3 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-ink-primary">
            Clarification Transcript
          </h3>
          <p className="text-xs text-ink-muted mt-0.5">
            Answer follow-up questions by voice or text before locking your scope agreement.
          </p>
        </div>
        {onGenerateScope && (
          <Button variant="accent" size="sm" onClick={onGenerateScope} disabled={generatingScope || messages.length === 0}>
            <FileText className="w-3.5 h-3.5" />
            {generatingScope ? 'Generating Scope...' : 'Generate Scope Document'}
          </Button>
        )}
      </div>

      <div className="divide-y divide-subtle max-h-[480px] overflow-y-auto">
        {messages.map((msg) => {
          const isUser = msg.role === 'user'
          return (
            <div
              key={msg.id}
              className={`px-5 py-4 animate-fade-in ${
                isUser ? 'bg-canvas' : 'bg-elevated'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span
                  className={`font-mono text-[10px] font-semibold uppercase tracking-widest ${
                    isUser ? 'text-ink-muted' : 'text-accent-ink'
                  }`}
                >
                  {isUser ? 'Client brief / reply' : 'Spot the Gap'}{Boolean(msg.demo) && ' · Demo'}
                </span>
                {!isUser && (
                  <AudioPlayer text={msg.content} language={msg.language || language} />
                )}
              </div>
              <p className="text-sm text-ink-primary leading-relaxed whitespace-pre-wrap max-w-[68ch]">
                {msg.content}
              </p>
              {msg.original_transcript && msg.original_transcript !== msg.content && (
                <details className="text-xs text-ink-muted mt-2">
                  <summary className="cursor-pointer">Original transcript</summary>
                  <p className="whitespace-pre-wrap mt-1">{msg.original_transcript}</p>
                </details>
              )}
            </div>
          )
        })}

        {sending && (
          <div className="px-5 py-4 bg-elevated animate-fade-in">
            <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-widest text-ink-muted">
              <span className="w-1.5 h-1.5 bg-accent animate-pulse" />
              <span>Analyzing reply &amp; preparing next question...</span>
            </div>
          </div>
        )}
      </div>

      <form onSubmit={handleSendText} className="p-4 border-t border-subtle bg-surface/60">
        <div className="flex items-end gap-3">
          <div className="shrink-0">
            <MicrophoneButton
              size="md"
              state={transcribing || sending ? 'processing' : voice.isRecording ? 'recording' : 'idle'}
              duration={voice.duration}
              onStart={voice.startRecording}
              onStop={voice.stopRecording}
            />
          </div>

          <textarea
            rows={2}
            value={inputText}
            aria-label="Clarification reply"
            disabled={sending || transcribing || voice.isRecording}
            onChange={(e) => { setInputText(e.target.value); if (!e.target.value) setSource(null) }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                handleSendText()
              }
            }}
            placeholder={transcribing ? 'Transcribing your voice reply...' : 'Reply by speaking or typing your answer...'}
            className="flex-1 rounded-sm border border-subtle bg-elevated px-3 py-2 text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-accent resize-none transition-colors"
          />

          <Button type="submit" disabled={!inputText.trim() || sending || transcribing || voice.isRecording} aria-label="Send reply" className="h-10 px-3.5">
            <Send className="w-4 h-4" />
          </Button>
        </div>
        {source?.demo && <p className="mt-2 text-xs text-[var(--status-warning)]">Demo transcript. Review before sending.</p>}
        {voice.error && <p role="alert" className="mt-2 text-xs text-[var(--status-danger)]">{voice.error}</p>}
      </form>
    </div>
  )
}
