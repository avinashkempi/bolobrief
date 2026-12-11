import { Link, useLocation } from 'react-router-dom'
import { LayoutGrid, FolderOpen, History, SlidersHorizontal, Menu, X, Command } from 'lucide-react'
import { useState } from 'react'
import { useApp } from '../../contexts/AppContext.jsx'
import { ThemeToggle } from '../common/ThemeToggle.jsx'

export function Sidebar({ onOpenCommand }) {
  const location = useLocation()
  const { serviceStatus, serviceDetails, demoMode, loadingSettings } = useApp()
  const [mobileOpen, setMobileOpen] = useState(false)

  const navItems = [
    { to: '/', label: 'Tasks', icon: LayoutGrid },
    { to: '/find-missing#saved-reviews', label: 'Recent reviews', icon: History },
    { to: '/projects', label: 'Projects', icon: FolderOpen },
    { to: '/settings', label: 'Settings', icon: SlidersHorizontal },
  ]

  const { pathname, hash } = location
  const isSavedReviews = pathname.startsWith('/find-missing/') || (pathname === '/find-missing' && hash === '#saved-reviews')
  const current = isSavedReviews ? '/find-missing#saved-reviews'
    : pathname === '/settings' ? '/settings'
      : (pathname === '/projects' || pathname.startsWith('/projects/')) && pathname !== '/projects/new' ? '/projects'
        : pathname.startsWith('/review/') ? null : '/'

  const telemetry = [
    { label: 'LLM ENGINE', ok: serviceStatus.llm, mode: serviceDetails?.llm?.mode },
    { label: 'SPEECH STT', ok: serviceStatus.stt, mode: serviceDetails?.stt?.mode },
    { label: 'VOICE TTS', ok: serviceStatus.tts, mode: serviceDetails?.tts?.mode },
  ]

  const content = (
    <div className="flex flex-col h-full bg-surface border-r border-subtle w-64 transition-colors duration-150">
      {/* Masthead */}
      <div className="px-5 py-5 border-b border-subtle flex items-center justify-between">
        <Link to="/" className="group block" onClick={() => setMobileOpen(false)}>
          <div className="flex items-center gap-2">
            <span className="inline-block w-2.5 h-2.5 bg-ink-primary rounded-xs" />
            <span className="font-editorial text-2xl text-ink-primary leading-none">Spot the Gap</span>
          </div>
        </Link>
        <button
          type="button"
          className="lg:hidden p-1.5 rounded-sm text-ink-muted hover:text-ink-primary hover:bg-canvas cursor-pointer"
          onClick={() => setMobileOpen(false)}
          aria-label="Close menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Command Bar Trigger */}
      <div className="px-4 pt-4 pb-2">
        <button
          type="button"
          onClick={() => {
            setMobileOpen(false)
            onOpenCommand?.()
          }}
          className="tactile-press w-full flex items-center justify-between px-3 py-2 bg-elevated border border-subtle hover:border-strong rounded-sm text-xs text-ink-muted hover:text-ink-primary cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Command className="w-3.5 h-3.5 text-ink-muted" />
            <span>Quick Jump</span>
          </span>
          <kbd className="font-mono text-[10px] px-1.5 py-0.5 bg-surface border border-subtle rounded-xs text-ink-muted">
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-3 space-y-1">
        <p className="px-2 pb-1.5 font-mono text-[10px] uppercase tracking-widest text-ink-muted">
          Workspace
        </p>
        {navItems.map((item) => {
          const Icon = item.icon
          const active = current === item.to
          return (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              aria-current={active ? 'location' : undefined}
              className={`selectable-row group relative flex items-center justify-between px-3 py-2.5 rounded-sm text-sm transition-colors duration-150 border-y border-r ${
                active
                  ? 'bg-elevated text-ink-primary font-semibold border-y-subtle border-r-subtle'
                  : 'text-ink-muted border-y-transparent border-r-transparent hover:bg-canvas/60 hover:text-ink-primary'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className={`w-4 h-4 ${active ? 'text-ink-primary' : 'text-ink-muted group-hover:text-ink-primary'}`} />
                <span>{item.label}</span>
              </span>
            </Link>
          )
        })}
      </nav>

      {/* Theme & Local Engine Telemetry */}
      <div className="p-4 border-t border-subtle bg-surface space-y-3">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] uppercase tracking-widest text-ink-muted">
            Appearance
          </span>
          <ThemeToggle />
        </div>

        <div className="pt-2.5 border-t border-subtle space-y-2">
          <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-widest text-ink-muted">
            <span>AI &amp; Speech</span>
            <span className={demoMode ? 'text-[var(--status-warning)]' : 'text-ink-primary'}>
              {loadingSettings ? 'CHECKING…' : demoMode ? 'DEMO MODE' : serviceStatus.llm ? 'LIVE AI' : 'OFFLINE'}
            </span>
          </div>
          <div className="divide-y divide-subtle">
            {telemetry.map((t) => {
              const badgeText =
                loadingSettings ? 'CHECKING…'
                  : t.mode === 'external' ? 'CLOUD'
                  : t.mode === 'local' ? 'LOCAL'
                    : t.mode === 'browser-fallback' ? 'BROWSER'
                      : t.mode === 'demo' ? 'DEMO' : t.ok ? 'ONLINE' : 'OFFLINE'
              return (
                <div key={t.label} className="py-1.5 flex items-center justify-between font-mono text-[11px]">
                  <span className="text-ink-muted">{t.label}</span>
                  <span className={`inline-flex items-center gap-1.5 ${t.ok ? 'text-[var(--status-success)]' : 'text-ink-muted'}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${t.ok ? 'bg-[var(--status-success)]' : t.mode === 'demo' ? 'bg-[var(--status-warning)]' : 'bg-ink-muted'}`} />
                    {badgeText}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )

  return (
    <>
      <div className="lg:hidden fixed top-3.5 left-3.5 right-3.5 z-40 flex items-center justify-between pointer-events-none">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="pointer-events-auto p-2 rounded-sm bg-elevated border border-strong text-ink-primary tactile-press cursor-pointer"
          aria-label="Open menu"
          aria-expanded={mobileOpen}
        >
          <Menu className="w-4 h-4" />
        </button>
        <div className="pointer-events-auto">
          <ThemeToggle />
        </div>
      </div>

      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-black/45" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 animate-fade-in">{content}</div>
        </div>
      )}

      <aside className="hidden lg:block shrink-0 sticky top-0 h-screen">{content}</aside>
    </>
  )
}
