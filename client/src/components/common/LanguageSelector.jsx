import { Languages } from 'lucide-react'

export const SUPPORTED_LANGUAGES = [
  { code: 'en-IN', label: 'English (India)' },
  { code: 'kn-IN', label: 'ಕನ್ನಡ (Kannada)' },
  { code: 'hi-IN', label: 'हिन्दी (Hindi)' },
  { code: 'ta-IN', label: 'தமிழ் (Tamil)' },
  { code: 'te-IN', label: 'తెలుగు (Telugu)' },
  { code: 'mr-IN', label: 'मराठी (Marathi)' },
  { code: 'auto', label: 'Auto-detect' },
]

export function LanguageSelector({ value, onChange, className = '' }) {
  return (
    <div
      className={`inline-flex items-center gap-2 bg-elevated border border-subtle hover:border-strong rounded-sm px-2.5 py-1.5 transition-colors duration-150 ${className}`}
    >
      <Languages className="w-3.5 h-3.5 text-accent shrink-0" />
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label="Select language"
        className="bg-transparent text-xs font-medium text-ink-primary focus:outline-none cursor-pointer pr-1"
      >
        {SUPPORTED_LANGUAGES.map((lang) => (
          <option key={lang.code} value={lang.code} className="bg-elevated text-ink-primary">
            {lang.label}
          </option>
        ))}
      </select>
    </div>
  )
}
