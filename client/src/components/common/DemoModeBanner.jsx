import { AlertTriangle, X } from 'lucide-react'
import { useApp } from '../../contexts/AppContext.jsx'

export function DemoModeBanner() {
  const { demoMode, demoBannerDismissed, dismissDemoBanner } = useApp()

  if (!demoMode || demoBannerDismissed) {
    return null
  }

  return (
    <div
      role="status"
      className="bg-surface border-b border-subtle px-5 sm:px-10 py-2.5 flex items-center justify-between gap-4 text-xs"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <AlertTriangle className="w-3.5 h-3.5 text-[var(--status-warning)] shrink-0" />
        <p className="text-ink-primary">
          <span className="font-mono text-[11px] uppercase tracking-widest text-[var(--status-warning)] font-semibold block sm:inline sm:mr-2">
            Demo Mode Active
          </span>
          <span className="text-ink-muted">
            Client brief analysis can show sample results. Quote, delivery, lesson and general reviews can use your own text offline.
          </span>
        </p>
      </div>
      <button
        type="button"
        onClick={dismissDemoBanner}
        aria-label="Dismiss demo mode notice"
        className="p-1 rounded-sm text-ink-muted hover:text-ink-primary hover:bg-elevated transition-colors cursor-pointer shrink-0"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  )
}
