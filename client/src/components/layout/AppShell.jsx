import { Sidebar } from './Sidebar.jsx'
import { DemoModeBanner } from '../common/DemoModeBanner.jsx'

export default function AppShell({ children }) {
  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <DemoModeBanner />
        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-8 pt-14 lg:pt-8">
          {children}
        </main>
      </div>
    </div>
  )
}
