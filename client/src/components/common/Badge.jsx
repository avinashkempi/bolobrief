export function Badge({ children, color = 'slate', dot = false, className = '' }) {
  const colors = {
    slate: 'text-ink-muted',
    indigo: 'text-accent-ink',
    accent: 'text-accent-ink',
    emerald: 'text-[var(--status-success)]',
    amber: 'text-[var(--status-warning)]',
    rose: 'text-[var(--status-danger)]',
    blue: 'text-[var(--status-info)]',
  }

  return (
    <span
      className={`status-pill inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm font-mono text-xs font-medium border ${colors[color] || colors.slate} ${className}`}
    >
      {dot && <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-current" />}
      {children}
    </span>
  )
}
