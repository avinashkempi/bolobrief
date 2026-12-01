import { useState, useEffect } from 'react'
import { Send, FileText } from 'lucide-react'
import { useAudioRecorder } from '../../hooks/useAudioRecorder.js'
import { transcribeAudio } from '../../api/conversations.js'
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
  const [transcribing, setTranscribing] = useState(false)

  const handleSendText = async (e) => {
    e?.preventDefault()
    if (!inputText.trim() || sending) return
    const text = inputText.trim()
    setInputText('')
    await onSendMessage(text)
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
        {messages.map((msg, idx) => {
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
                  [{String(idx + 1).padStart(2, '0')}] {isUser ? 'CLIENT BRIEF / REPLY' : 'BOLOBRIEF PARTNER'}
                </span>
                {!isUser && (
                  <AudioPlayer text={msg.content} language={msg.language || language} />
                )}
              </div>
              <p className="text-sm text-ink-primary leading-relaxed whitespace-pre-wrap max-w-[68ch]">
                {msg.content}
              </p>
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
            <VoiceReplyButton
              language={language}
              onTranscript={(t) => setInputText((prev) => (prev ? `${prev} ${t}` : t))}
              onProcessingChange={setTranscribing}
              disabled={sending || transcribing}
            />
          </div>

          <textarea
            rows={2}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                handleSendText()
              }
            }}
            placeholder={transcribing ? 'Transcribing your voice reply...' : 'Reply by speaking or typing your answer...'}
            className="flex-1 rounded-sm border border-subtle bg-elevated px-3 py-2 text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-accent resize-none transition-colors"
          />

          <Button type="submit" disabled={!inputText.trim() || sending} aria-label="Send reply" className="h-10 px-3.5">
            <Send className="w-4 h-4" />
          </Button>
        </div>
      </form>
    </div>
  )
}

function VoiceReplyButton({ language, onTranscript, onProcessingChange, disabled }) {
  const { isRecording, startRecording, stopRecording, audioBlob, duration, error } = useAudioRecorder()
  const [processing, setProcessing] = useState(false)
  const [lastBlob, setLastBlob] = useState(null)

  useEffect(() => {
    if (!audioBlob || audioBlob === lastBlob || isRecording) return
    let cancelled = false
    setLastBlob(audioBlob)
    setProcessing(true)
    onProcessingChange?.(true)
    transcribeAudio(audioBlob, language).then(({ data }) => {
      if (cancelled) return
      setProcessing(false)
      onProcessingChange?.(false)
      if (data?.text) onTranscript(data.text)
    })
    return () => { cancelled = true }
  }, [audioBlob, lastBlob, isRecording, language, onTranscript, onProcessingChange])

  return (
    <div title={error || 'Speak your reply'}>
      <MicrophoneButton
        size="md"
        state={processing ? 'processing' : isRecording ? 'recording' : 'idle'}
        duration={duration}
        onStart={disabled ? undefined : startRecording}
        onStop={stopRecording}
      />
    </div>
  )
}
