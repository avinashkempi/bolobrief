export function WaveformDisplay({ audioLevel = 0, isRecording = false }) {
  const bars = [0.4, 0.7, 1.0, 0.8, 0.5, 0.9, 0.6, 1.0, 0.7, 0.4, 0.8, 0.5]

  if (!isRecording) return null

  return (
    <div className="flex items-center justify-center gap-1.5 h-10 my-2" aria-hidden="true">
      {bars.map((base, idx) => {
        const dynamicHeight = Math.max(20, Math.min(100, Math.round((0.25 + audioLevel * base) * 100)))
        return (
          <div
            key={idx}
            className="w-1.5 bg-rose-500 rounded-full transition-all duration-75"
            style={{ height: `${dynamicHeight}%` }}
          />
        )
      })}
    </div>
  )
}
