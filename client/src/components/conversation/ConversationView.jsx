import { useState, useEffect } from 'react'
import { Send, FileText, Sparkles } from 'lucide-react'
import { useAudioRecorder } from '../../hooks/useAudioRecorder.js'
import { transcribeAudio } from '../../api/conversations.js'
import { MicrophoneButton } from '../voice/MicrophoneButton.jsx'
import { WaveformDisplay } from '../voice/WaveformDisplay.jsx'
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
  const { isRecording, startRecording, stopRecording, duration, audioLevel, error: micError } = useAudioRecorder()

  const handleStopAndTranscribe = async () => {
    stopRecording()
  }

  // Handle recording stop via a wrapper so we get the blob cleanly
  const handleMicStart = async () => {
    await startRecording()
  }

  const handleSendText = async (e) => {
    e?.preventDefault()
    if (!inputText.trim() || sending) return
    const text = inputText.trim()
    setInputText('')
    await onSendMessage(text)
  }

  const handleVoiceReply = async (blob) => {
    if (!blob) return
    setTranscribing(true)
    const { data } = await transcribeAudio(blob, language)
    setTranscribing(false)
    if (data?.text) {
      setInputText(data.text)
    }
  }

  return (
    <div className="flex flex-col bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/50">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Requirement Clarification</h3>
          <p className="text-xs text-slate-500">Answer BoloBrief&apos;s questions by voice or text before generating your scope.</p>
        </div>
        {onGenerateScope && (
          <Button size="sm" onClick={onGenerateScope} disabled={generatingScope || messages.length === 0}>
            <FileText className="w-3.5 h-3.5" />
            {generatingScope ? 'Generating Scope...' : 'Generate Scope Document'}
          </Button>
        )}
      </div>

      <div className="p-5 space-y-4 max-h-[460px] overflow-y-auto">
        {messages.map((msg) => {
          const isUser = msg.role === 'user'
          return (
            <div key={msg.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[82%] rounded-xl px-4 py-3 text-sm leading-relaxed space-y-2 ${
                  isUser
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-800 border border-slate-200/70'
                }`}
              >
                {!isUser && (
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-indigo-600 uppercase tracking-wide">
                    <Sparkles className="w-3 h-3" /> BoloBrief AI
                  </div>
                )}
                <p className="whitespace-pre-wrap">{msg.content}</p>
                {!isUser && (
                  <div className="pt-1">
                    <AudioPlayer text={msg.content} language={msg.language || language} />
                  </div>
                )}
              </div>
            </div>
          )
        })}

        {sending && (
          <div className="flex justify-start">
            <div className="bg-slate-100 border border-slate-200/70 rounded-xl px-4 py-3 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-slate-400 typing-dot" />
              <span className="w-2 h-2 rounded-full bg-slate-400 typing-dot" />
              <span className="w-2 h-2 rounded-full bg-slate-400 typing-dot" />
            </div>
          </div>
        )}
      </div>

      <form onSubmit={handleSendText} className="p-4 border-t border-slate-100 bg-slate-50/40 space-y-3">
        {micError && <p className="text-xs text-rose-600">{micError}</p>}
        {isRecording && <WaveformDisplay audioLevel={audioLevel} isRecording={isRecording} />}

        <div className="flex items-end gap-3">
          <div className="shrink-0">
            <VoiceReplyButton
              language={language}
              onTranscript={(t) => setInputText((prev) => (prev ? `${prev} ${t}` : t))}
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
            placeholder="Reply by speaking or typing your answer..."
            className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 resize-none"
          />

          <Button type="submit" disabled={!inputText.trim() || sending}>
            <Send className="w-4 h-4" />
          </Button>
        </div>
      </form>
    </div>
  )
}

function VoiceReplyButton({ language, onTranscript, disabled }) {
  const { isRecording, startRecording, stopRecording, audioBlob, duration, error } = useAudioRecorder()
  const [processing, setProcessing] = useState(false)
  const [lastBlob, setLastBlob] = useState(null)

  useEffect(() => {
    if (!audioBlob || audioBlob === lastBlob || isRecording) return
    let cancelled = false
    setLastBlob(audioBlob)
    setProcessing(true)
    transcribeAudio(audioBlob, language).then(({ data }) => {
      if (cancelled) return
      setProcessing(false)
      if (data?.text) onTranscript(data.text)
    })
    return () => { cancelled = true }
  }, [audioBlob, lastBlob, isRecording, language, onTranscript])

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
