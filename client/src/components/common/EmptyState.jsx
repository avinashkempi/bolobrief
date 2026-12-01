export function EmptyState({ icon: Icon, title, description, action, code = '00', className = '' }) {
  return (
    <div className={`studio-grid bg-elevated border border-dashed border-strong rounded-sm py-14 px-6 text-center transition-colors duration-150 ${className}`}>
      <div className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-widest text-ink-muted mb-3">
        <span>[{code}]</span>
        {Icon && <Icon className="w-3.5 h-3.5 text-ink-muted" />}
      </div>
      <h3 className="font-editorial text-2xl text-ink-primary">{title}</h3>
      {description && (
        <p className="mt-2 text-sm text-ink-muted max-w-md mx-auto leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-6">{action}</div>}
    </div>
  )
}
