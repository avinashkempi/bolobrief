import { Sun, Moon } from 'lucide-react'
import { useTheme } from '../../hooks/useTheme.js'

export function ThemeToggle({ className = '' }) {
  const { isDark, toggleTheme } = useTheme()

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to Warm Paper (Light)' : 'Switch to Matte Obsidian (Dark)'}
      className={`tactile-press inline-flex items-center gap-2 px-2.5 py-1.5 rounded-sm bg-elevated border border-subtle hover:border-strong text-ink-muted hover:text-ink-primary cursor-pointer ${className}`}
    >
      {isDark ? (
        <Sun className="w-3.5 h-3.5 text-accent" />
      ) : (
        <Moon className="w-3.5 h-3.5 text-ink-primary" />
      )}
      <span className="font-mono text-[10px] uppercase tracking-widest">
        {isDark ? 'OBSIDIAN' : 'PAPER'}
      </span>
    </button>
  )
}
