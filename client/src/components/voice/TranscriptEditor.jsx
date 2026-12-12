import { Badge } from '../common/Badge.jsx'
import { Button } from '../common/Button.jsx'
import { Check, RotateCcw } from 'lucide-react'

export function TranscriptEditor({
  value,
  onChange,
  language,
  isDemo = false,
  onConfirm,
  onReRecord,
  confirmLabel = 'Confirm & Analyze Requirements',
  loading = false,
}) {
  return (
    <div className="panel relative p-5 space-y-4 animate-fade-in">
      {loading && (
        <div className="absolute top-0 inset-x-0 h-[2px] bg-subtle overflow-hidden">
          <div className="w-1/2 h-full bg-accent api-beam" />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-subtle">
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-[11px] uppercase tracking-widest text-ink-muted">
            TRANSCRIPT
          </span>
          {language && <Badge color="accent" dot>{language}</Badge>}
          {isDemo && <Badge color="amber">Sample transcript</Badge>}
        </div>
        <span className="font-mono text-[11px] text-ink-muted">
          Verify domain terms before extraction
        </span>
      </div>

      <textarea
        aria-label="Request or transcript"
        rows={6}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Type or edit the client requirements here..."
        disabled={loading}
        className="workspace-field"
      />

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        {onReRecord ? (
          <Button variant="secondary" size="sm" onClick={onReRecord} disabled={loading}>
            <RotateCcw className="w-3.5 h-3.5" /> Re-record
          </Button>
        ) : (
          <div />
        )}
        <Button variant="accent" onClick={onConfirm} disabled={loading || !value.trim()}>
          <Check className="w-4 h-4" />
          {loading ? 'Analyzing...' : confirmLabel}
        </Button>
      </div>
    </div>
  )
}
