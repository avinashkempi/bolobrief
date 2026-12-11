import { useState, useEffect } from 'react'
import { Sidebar } from './Sidebar.jsx'
import { DemoModeBanner } from '../common/DemoModeBanner.jsx'
import { CommandPalette } from '../common/CommandPalette.jsx'

export default function AppShell({ children }) {
  const [commandOpen, setCommandOpen] = useState(false)

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCommandOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <div className="min-h-screen flex bg-canvas text-ink-primary transition-colors duration-150">
      <Sidebar onOpenCommand={() => setCommandOpen(true)} />
      <div className="flex-1 flex flex-col min-w-0 pt-16 lg:pt-0">
        <DemoModeBanner />
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 xl:px-10 py-7 lg:py-10">
          {children}
        </main>
      </div>
      <CommandPalette open={commandOpen} onClose={() => setCommandOpen(false)} />
    </div>
  )
}
