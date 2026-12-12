import { Badge } from './Badge.jsx'

const labels = { external: 'Cloud', local: 'Local' }

export function ServiceStatus({ ok, mode, loading }) {
  if (loading) return <Badge>Checking…</Badge>
  if (mode === 'demo') return <Badge color="amber" dot>Demo</Badge>
  if (mode === 'browser-fallback') return <Badge color="blue" dot>Browser fallback</Badge>
  if (ok) return <Badge color="emerald" dot>{labels[mode] || 'Online'}</Badge>
  return <Badge dot>Offline</Badge>
}
