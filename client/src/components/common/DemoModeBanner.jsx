import { AlertTriangle, X } from 'lucide-react'
import { useApp } from '../../contexts/AppContext.jsx'

export function DemoModeBanner() {
  const { demoMode, demoBannerDismissed, dismissDemoBanner, serviceStatus } = useApp()
  if (!demoMode || demoBannerDismissed) return null

  return (
    <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 text-amber-900 text-xs sm:text-sm flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5">
        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
        <span>
          <strong>Demo Mode Active:</strong>{' '}
          {!serviceStatus.ollama
            ? 'Local AI/speech services are offline — using realistic sample responses so you can explore the full workflow.'
            : 'Demo mode is enabled in Settings. Sample responses are shown.'}
        </span>
      </div>
      <button
        onClick={dismissDemoBanner}
        className="text-amber-700 hover:text-amber-900 p-1 rounded cursor-pointer"
        aria-label="Dismiss demo banner"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  )
}
