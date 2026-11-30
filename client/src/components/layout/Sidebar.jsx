import { Link, useLocation } from 'react-router-dom'
import { LayoutDashboard, Mic, Settings, ShieldCheck, Menu, X } from 'lucide-react'
import { useState } from 'react'
import { useApp } from '../../contexts/AppContext.jsx'

export function Sidebar() {
  const location = useLocation()
  const { demoMode, serviceStatus } = useApp()
  const [mobileOpen, setMobileOpen] = useState(false)

  const navItems = [
    { to: '/', label: 'Projects', icon: LayoutDashboard },
    { to: '/projects/new', label: 'New Voice Brief', icon: Mic },
    { to: '/settings', label: 'Settings', icon: Settings },
  ]

  const isActive = (path) => {
    if (path === '/') return location.pathname === '/'
    return location.pathname.startsWith(path)
  }

  const content = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 w-64">
      <div className="px-5 py-5 border-b border-slate-100 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2.5" onClick={() => setMobileOpen(false)}>
          <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <span className="font-semibold text-slate-900 text-base tracking-tight">BoloBrief</span>
            <p className="text-[11px] text-slate-500 leading-none">Protect your work</p>
          </div>
        </Link>
        <button className="lg:hidden p-1 text-slate-500" onClick={() => setMobileOpen(false)}>
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 p-3 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon
          const active = isActive(item.to)
          return (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-all duration-150 ${
                active
                  ? 'bg-indigo-50 text-indigo-700'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? 'text-indigo-600' : 'text-slate-400'}`} />
              {item.label}
            </Link>
          )
        })}
      </nav>

      <div className="p-4 border-t border-slate-100 space-y-2 text-xs text-slate-500">
        <div className="flex items-center justify-between">
          <span>AI Engine (Qwen)</span>
          <span className={`w-2 h-2 rounded-full ${serviceStatus.ollama ? 'bg-emerald-500' : 'bg-amber-400'}`} />
        </div>
        <div className="flex items-center justify-between">
          <span>Speech (SraVaani)</span>
          <span className={`w-2 h-2 rounded-full ${serviceStatus.stt ? 'bg-emerald-500' : 'bg-slate-300'}`} />
        </div>
        <div className="flex items-center justify-between">
          <span>Voice (DhVaani)</span>
          <span className={`w-2 h-2 rounded-full ${serviceStatus.tts ? 'bg-emerald-500' : 'bg-slate-300'}`} />
        </div>
        {demoMode && (
          <div className="pt-1 text-[11px] font-medium text-amber-700">
            Running in Demo Mode
          </div>
        )}
      </div>
    </div>
  )

  return (
    <>
      <button
        onClick={() => setMobileOpen(true)}
        className="lg:hidden fixed top-3 left-3 z-40 p-2 rounded-lg bg-white border border-slate-200 shadow-xs text-slate-700"
        aria-label="Open menu"
      >
        <Menu className="w-5 h-5" />
      </button>

      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-slate-900/30" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10">{content}</div>
        </div>
      )}

      <aside className="hidden lg:block shrink-0">{content}</aside>
    </>
  )
}
