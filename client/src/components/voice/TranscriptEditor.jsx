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
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-slate-900">Review & Edit Transcript</h3>
          {language && <Badge color="indigo">{language}</Badge>}
          {isDemo && <Badge color="amber">Demo Transcript</Badge>}
        </div>
        <span className="text-xs text-slate-500">Verify technical terms before continuing</span>
      </div>

      <textarea
        rows={5}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Type or edit the client requirements here..."
        className="w-full rounded-lg border border-slate-200 p-3 text-sm text-slate-800 leading-relaxed focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        {onReRecord ? (
          <Button variant="secondary" size="sm" onClick={onReRecord} disabled={loading}>
            <RotateCcw className="w-3.5 h-3.5" /> Re-record
          </Button>
        ) : (
          <div />
        )}
        <Button onClick={onConfirm} disabled={loading || !value.trim()}>
          <Check className="w-4 h-4" />
          {loading ? 'Analyzing...' : confirmLabel}
        </Button>
      </div>
    </div>
  )
}
