export function WaveformDisplay({ audioLevel = 0, isRecording = false }) {
  const profile = [
    0.28, 0.42, 0.58, 0.72, 0.5, 0.85, 0.96, 0.68, 0.9, 1.0, 0.78,
    0.78, 1.0, 0.9, 0.68, 0.96, 0.85, 0.5, 0.72, 0.58, 0.42, 0.28,
  ]

  if (!isRecording) return null

  return (
    <div
      className="flex items-center justify-center gap-1 h-12 px-4 py-2 rounded-sm bg-elevated border border-subtle"
      aria-hidden="true"
    >
      {profile.map((weight, idx) => {
        const dynamicScale = Math.max(0.15, Math.min(1, 0.15 + audioLevel * weight * 1.15))
        const isPeak = dynamicScale > 0.72
        return (
          <div
            key={idx}
            className={`w-[3px] h-8 rounded-none transition-transform duration-75 ease-out will-change-transform ${
              isPeak ? 'bg-ink-primary' : 'bg-ink-muted'
            }`}
            style={{ transform: `scaleY(${dynamicScale})` }}
          />
        )
      })}
    </div>
  )
}
