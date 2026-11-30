import { Loader2 } from 'lucide-react'

export function LoadingSpinner({ label = 'Loading...', size = 'md' }) {
  const sizes = { sm: 'w-4 h-4', md: 'w-6 h-6', lg: 'w-8 h-8' }
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-8 text-slate-500">
      <Loader2 className={`${sizes[size]} animate-spin text-indigo-600`} />
      {label && <p className="text-sm">{label}</p>}
    </div>
  )
}
