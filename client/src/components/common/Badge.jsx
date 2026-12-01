export function Badge({ children, color = 'slate', dot = false, className = '' }) {
  const colors = {
    slate: 'bg-surface text-ink-muted border-subtle',
    indigo: 'bg-accent/10 text-accent-ink border-accent/25',
    accent: 'bg-accent/10 text-accent-ink border-accent/25',
    emerald: 'bg-emerald-500/10 text-[var(--status-success)] border-emerald-500/25',
    amber: 'bg-amber-500/10 text-[var(--status-warning)] border-amber-500/25',
    rose: 'bg-rose-500/10 text-[var(--status-danger)] border-rose-500/25',
    blue: 'bg-blue-500/10 text-[var(--status-info)] border-blue-500/25',
  }

  const dotColors = {
    slate: 'bg-ink-muted',
    indigo: 'bg-accent',
    accent: 'bg-accent',
    emerald: 'bg-[var(--status-success)]',
    amber: 'bg-[var(--status-warning)]',
    rose: 'bg-[var(--status-danger)]',
    blue: 'bg-[var(--status-info)]',
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm font-mono text-[11px] font-medium tracking-wide border ${colors[color] || colors.slate} ${className}`}
    >
      {dot && <span className={`w-1.5 h-1.5 rounded-full ${dotColors[color] || dotColors.slate}`} />}
      {children}
    </span>
  )
}
