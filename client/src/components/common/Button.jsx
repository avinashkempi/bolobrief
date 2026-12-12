import { Link } from 'react-router-dom'

const base = 'action tactile-press inline-flex items-center justify-center gap-2 font-semibold rounded-sm border cursor-pointer select-none'

const variants = {
  primary: 'bg-accent text-accent-fg border-accent not-disabled:hover:bg-accent-hover not-disabled:hover:border-accent-hover',
  secondary: 'bg-elevated text-ink-primary border-subtle not-disabled:hover:border-strong not-disabled:hover:bg-surface',
  ghost: 'bg-transparent text-ink-muted border-transparent not-disabled:hover:bg-surface not-disabled:hover:text-ink-primary',
  danger: 'bg-[var(--status-danger)] text-accent-fg border-[var(--status-danger)] not-disabled:hover:opacity-90',
  success: 'bg-[var(--status-success)] text-accent-fg border-[var(--status-success)] not-disabled:hover:opacity-90',
}

const sizes = {
  sm: 'text-xs min-h-8 px-2.5 py-1.5',
  md: 'text-sm min-h-10 px-3.5 py-2',
  lg: 'text-sm min-h-11 px-4.5 py-2.5',
}

function actionClass(variant, size, className) {
  return [base, variants[variant] || variants.primary, sizes[size] || sizes.md, className].join(' ')
}

export function Button({ children, variant, size, className, type = 'button', ...props }) {
  return (
    <button type={type} className={actionClass(variant, size, className)} {...props}>
      {children}
    </button>
  )
}

export function ButtonLink({ children, variant, size, className, ...props }) {
  return (
    <Link className={actionClass(variant, size, className)} {...props}>
      {children}
    </Link>
  )
}
