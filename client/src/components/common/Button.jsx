export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  disabled = false,
  type = 'button',
  ...props
}) {
  const base =
    'tactile-press inline-flex items-center justify-center gap-2 font-medium rounded-sm border disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer select-none'

  const variants = {
    primary:
      'bg-accent text-accent-fg border-accent hover:bg-accent-hover hover:border-accent-hover',
    accent:
      'bg-accent text-accent-fg border-accent hover:bg-accent-hover hover:border-accent-hover',
    secondary:
      'bg-elevated text-ink-primary border-subtle hover:border-strong hover:bg-surface',
    ghost:
      'bg-transparent text-ink-muted border-transparent hover:bg-surface hover:text-ink-primary',
    danger:
      'bg-[var(--status-danger)] text-accent-fg border-[var(--status-danger)] hover:opacity-90',
    success:
      'bg-[var(--status-success)] text-accent-fg border-[var(--status-success)] hover:opacity-90',
  }

  const sizes = {
    sm: 'text-xs px-2.5 py-1.5',
    md: 'text-sm px-3.5 py-2',
    lg: 'text-sm px-4.5 py-2.5',
  }

  return (
    <button
      type={type}
      disabled={disabled}
      className={`${base} ${variants[variant] || variants.primary} ${sizes[size] || sizes.md} ${className}`}
      {...props}
    >
      {children}
    </button>
  )
}
