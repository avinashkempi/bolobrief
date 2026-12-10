import { MicrophoneButton } from './MicrophoneButton.jsx'
import { WaveformDisplay } from './WaveformDisplay.jsx'

export function VoiceCapture({ voice, label }) {
  return (
    <div className="studio-grid border border-subtle bg-surface/40 rounded-sm py-5 px-3 flex flex-col items-center gap-3 text-center">
      <MicrophoneButton
        state={voice.processing ? 'processing' : voice.isRecording ? 'recording' : 'idle'}
        duration={voice.duration}
        onStart={voice.startRecording}
        onStop={voice.stopRecording}
        idleLabel={label}
      />
      {voice.isRecording && <WaveformDisplay audioLevel={voice.audioLevel} isRecording />}
      {voice.error && <p role="alert" className="text-sm text-[var(--status-danger)]">{voice.error}</p>}
    </div>
  )
}
