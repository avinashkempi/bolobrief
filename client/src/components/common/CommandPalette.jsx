import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, AudioWaveform, LayoutGrid, SlidersHorizontal, ArrowRight, CornerDownLeft } from 'lucide-react'
import { listProjects } from '../../api/projects.js'
import { startReviewLabel } from '../../utils/reviewTasks.js'

export function CommandPalette({ open, onClose }) {
  const dialogRef = useRef(null)
  const inputRef = useRef(null)
  const navigate = useNavigate()

  const [query, setQuery] = useState('')
  const [projects, setProjects] = useState([])
  const [activeIndex, setActiveIndex] = useState(0)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (open) {
      if (!dialog.open) {
        dialog.showModal()
      }
      setQuery('')
      setActiveIndex(0)
      inputRef.current?.focus()
      listProjects().then(({ data }) => {
        if (data?.projects) setProjects(data.projects)
      })
    } else if (dialog.open) {
      dialog.close()
    }
  }, [open])

  // Fallback for browsers without <dialog closedby="any"> (e.g., Safari)
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return

    const outside = (e) => {
      const r = dialog.getBoundingClientRect()
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
    }

    let pressedOutside = false
    const onPointerDown = (e) => { pressedOutside = outside(e) }
    const onPointerUp = (e) => {
      if (pressedOutside && outside(e)) dialog.close()
    }

    dialog.addEventListener('pointerdown', onPointerDown)
    dialog.addEventListener('pointerup', onPointerUp)
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown)
      dialog.removeEventListener('pointerup', onPointerUp)
    }
  }, [])

  const baseActions = [
    {
      id: 'new-review',
      label: startReviewLabel,
      meta: 'VOICE OR TEXT',
      icon: AudioWaveform,
      to: '/find-missing',
    },
    {
      id: 'new-brief',
      label: 'Review a client brief',
      meta: 'RECORD / TRANSCRIBE',
      icon: AudioWaveform,
      to: '/projects/new',
    },
    {
      id: 'renovation-quote',
      label: 'Check a renovation quote',
      meta: 'BATHROOM',
      icon: ArrowRight,
      to: '/workflows/renovation-quote/new',
    },
    {
      id: 'dashboard',
      label: 'Client projects',
      meta: 'OVERVIEW',
      icon: LayoutGrid,
      to: '/projects',
    },
    {
      id: 'settings',
      label: 'Voice & Engine Settings',
      meta: 'CONFIG',
      icon: SlidersHorizontal,
      to: '/settings',
    },
  ]

  const projectItems = projects.map((p) => ({
    id: `proj-${p.id}`,
    label: p.name,
    meta: `${(p.status || 'draft').toUpperCase()} · ${p.language || 'en-IN'}`,
    icon: ArrowRight,
    to: `/projects/${p.id}`,
  }))

  const allItems = [...baseActions, ...projectItems]
  const q = query.trim().toLowerCase()
  const filtered = q
    ? allItems.filter(
        (item) =>
          item.label.toLowerCase().includes(q) || item.meta.toLowerCase().includes(q)
      )
    : allItems

  const handleSelect = (item) => {
    onClose()
    navigate(item.to)
  }

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((prev) => (filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0))
    } else if (e.key === 'Enter' && filtered[activeIndex]) {
      e.preventDefault()
      handleSelect(filtered[activeIndex])
    }
  }

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-label="Quick command palette"
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = ''
        onClose()
      }}
      className="m-auto w-[min(92vw,34rem)] p-0 bg-canvas text-ink-primary border border-strong rounded-sm shadow-2xl overflow-hidden"
    >
      <div className="flex items-center gap-3 px-4 py-3 border-b border-subtle bg-elevated">
        <Search className="w-4 h-4 text-accent shrink-0" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActiveIndex(0)
          }}
          onKeyDown={handleKeyDown}
          placeholder="Search actions and projects"
          className="flex-1 bg-transparent text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none"
          aria-label="Search actions and projects"
        />
        <kbd className="font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 bg-surface border border-subtle rounded-sm text-ink-muted">
          ESC
        </kbd>
      </div>

      <div className="max-h-80 overflow-y-auto divide-y divide-subtle">
        {filtered.length === 0 ? (
          <div className="px-4 py-8 text-center font-mono text-xs text-ink-muted">
            No matching commands or projects.
          </div>
        ) : (
          filtered.map((item, idx) => {
            const Icon = item.icon
            const isSelected = idx === activeIndex
            return (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => handleSelect(item)}
                className={`w-full flex items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors cursor-pointer ${
                  isSelected ? 'bg-surface text-ink-primary' : 'bg-canvas text-ink-muted hover:bg-surface'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className={`w-4 h-4 shrink-0 ${isSelected ? 'text-accent' : 'text-ink-muted'}`} />
                  <span className="text-sm font-medium truncate text-ink-primary">{item.label}</span>
                </span>
                <span className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                    {item.meta}
                  </span>
                  {isSelected && <CornerDownLeft className="w-3.5 h-3.5 text-accent" />}
                </span>
              </button>
            )
          })
        )}
      </div>

      <div className="px-4 py-2 bg-surface border-t border-subtle flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-ink-muted">
        <span>↑↓ Navigate · ↵ Open</span>
        <span>Spot the Gap</span>
      </div>
    </dialog>
  )
}
