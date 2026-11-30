import { Mic, Square, Loader2 } from 'lucide-react'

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
  size = 'lg', // 'md' | 'lg'
}) {
  const isLg = size === 'lg'
  const btnSize = isLg ? 'w-24 h-24' : 'w-14 h-14'
  const iconSize = isLg ? 'w-9 h-9' : 'w-6 h-6'

  const handleClick = () => {
    if (state === 'idle') onStart?.()
    else if (state === 'recording') onStop?.()
  }

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="relative flex items-center justify-center">
        {state === 'recording' && (
          <>
            <span className={`absolute ${btnSize} rounded-full bg-rose-400 mic-pulse-ring`} />
            <span className={`absolute ${btnSize} rounded-full bg-rose-300 mic-pulse-ring-outer`} />
          </>
        )}

        <button
          type="button"
          onClick={handleClick}
          disabled={state === 'processing'}
          className={`relative z-10 ${btnSize} rounded-full flex items-center justify-center transition-all duration-150 cursor-pointer focus:outline-none focus:ring-4 ${
            state === 'recording'
              ? 'bg-rose-600 text-white hover:bg-rose-700 focus:ring-rose-500/30 shadow-lg'
              : state === 'processing'
                ? 'bg-indigo-100 text-indigo-600 cursor-wait'
                : 'bg-indigo-600 text-white hover:bg-indigo-700 focus:ring-indigo-500/30 shadow-md hover:shadow-lg'
          }`}
          aria-label={state === 'recording' ? 'Stop recording' : 'Start recording'}
        >
          {state === 'idle' && <Mic className={iconSize} />}
          {state === 'recording' && <Square className={isLg ? 'w-7 h-7 fill-current' : 'w-5 h-5 fill-current'} />}
          {state === 'processing' && <Loader2 className={`${iconSize} animate-spin`} />}
        </button>
      </div>

      {isLg && (
        <div className="text-center">
          {state === 'idle' && <p className="text-sm font-medium text-slate-700">{idleLabel}</p>}
          {state === 'recording' && (
            <p className="text-sm font-medium text-rose-600 tabular-nums">
              Recording {formatDuration(duration)} — Tap to stop
            </p>
          )}
          {state === 'processing' && (
            <p className="text-sm font-medium text-indigo-600">Transcribing speech...</p>
          )}
        </div>
      )}
    </div>
  )
}
