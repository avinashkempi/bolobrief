import { MicrophoneButton } from './MicrophoneButton.jsx'
import { WaveformDisplay } from './WaveformDisplay.jsx'

export function VoiceCapture({ voice, label }) {
  return (
    <div className="panel panel-muted flex flex-wrap items-center gap-3 px-3 py-2.5">
      <MicrophoneButton
        size="md"
        inline
        state={voice.processing ? 'processing' : voice.isRecording ? 'recording' : 'idle'}
        duration={voice.duration}
        onStart={voice.startRecording}
        onStop={voice.stopRecording}
        idleLabel={label}
      />
      {voice.isRecording && <WaveformDisplay audioLevel={voice.audioLevel} isRecording />}
      {voice.error && <p role="alert" className="w-full text-sm text-[var(--status-danger)]">{voice.error}</p>}
    </div>
  )
}
