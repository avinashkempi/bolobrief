export function LoadingSpinner({ label = 'Processing...', size = 'md' }) {
  const widthClass = size === 'sm' ? 'w-32' : size === 'lg' ? 'w-56' : 'w-44'

  return (
    <div
      className="flex flex-col items-center justify-center gap-3 py-8 text-ink-primary"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-widest text-ink-muted">
        <span className="inline-block w-1.5 h-1.5 bg-accent animate-pulse" />
        <span>{label}</span>
      </div>
      <div className={`${widthClass} h-[2px] bg-subtle overflow-hidden`}>
        <div className="w-1/2 h-full bg-accent api-beam" />
      </div>
    </div>
  )
}
