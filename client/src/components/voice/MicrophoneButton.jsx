import { Mic, Square, AudioWaveform } from 'lucide-react'

function formatDuration(sec) {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export function MicrophoneButton({
  state = 'idle', // 'idle' | 'recording' | 'processing'
  duration = 0,
  onStart,
  onStop,
  idleLabel = 'Tap to speak your client requirements',
  inline = false,
  size = 'lg', // 'md' | 'lg'
}) {
  const isLg = size === 'lg'
  const btnSize = isLg ? 'w-20 h-20' : 'w-11 h-11'
  const iconSize = isLg ? 'w-7 h-7' : 'w-4 h-4'

  const handleClick = () => {
    if (state === 'idle') onStart?.()
    else if (state === 'recording') onStop?.()
  }

  return (
    <div className={inline ? 'flex items-center gap-3' : 'flex flex-col items-center gap-4'}>
      <div className="relative flex items-center justify-center">
        {state === 'recording' && (
          <span
            className={`absolute ${btnSize} rounded-full border border-[var(--status-danger)] mic-pulse-ring pointer-events-none`}
          />
        )}

        <button
          type="button"
          onClick={handleClick}
          disabled={state === 'processing'}
          className={`group relative z-10 ${btnSize} rounded-full flex items-center justify-center border tactile-press cursor-pointer ${state === 'recording'
            ? 'bg-[var(--status-danger)] text-accent-fg border-[var(--status-danger)]'
            : state === 'processing'
              ? 'bg-surface text-ink-muted border-strong cursor-wait'
              : inline ? 'bg-elevated text-ink-primary border-strong hover:bg-surface'
                : 'bg-accent text-accent-fg border-accent hover:bg-accent-hover hover:border-accent-hover'
            }`}
          aria-label={
            state === 'recording'
              ? 'Stop recording'
              : state === 'processing'
                ? 'Processing speech'
                : 'Start recording'
          }
        >
          {state === 'idle' && (
            <Mic className={`${iconSize} transition-transform duration-150 group-hover:scale-105`} />
          )}
          {state === 'recording' && (
            <Square className={`${isLg ? 'w-6 h-6' : 'w-3.5 h-3.5'} fill-current rounded-xs`} />
          )}
          {state === 'processing' && (
            <AudioWaveform className={`${iconSize} text-ink-primary animate-pulse`} />
          )}
        </button>
      </div>

      {(isLg || inline) && (
        <div className={inline ? 'space-y-1 text-left' : 'space-y-2 text-center'}>
          {state === 'idle' && (
            <p className="text-sm font-medium">{idleLabel}</p>
          )}
          {state === 'recording' && (
            <div className="inline-flex items-center gap-2.5 px-3 py-1 rounded-sm bg-elevated border border-[var(--status-danger)]/40 font-mono text-xs text-ink-primary">
              <span className="w-2 h-2 rounded-full bg-[var(--status-danger)] animate-pulse" />
              <span className="font-semibold tabular-nums">REC {formatDuration(duration)}</span>
              <span className="text-ink-muted">· Stop recording</span>
            </div>
          )}
          {state === 'processing' && (
            <div role="status" className={inline ? 'space-y-2' : 'flex flex-col items-center gap-2'}>
              <p className="font-mono text-xs uppercase tracking-widest text-ink-muted">
                Transcribing Audio...
              </p>
              <div className="w-40 h-[2px] bg-subtle overflow-hidden">
                <div className="w-1/2 h-full bg-ink-primary api-beam" />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
