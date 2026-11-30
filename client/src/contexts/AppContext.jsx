import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { getSettings, updateSettings } from '../api/settings.js'

const AppContext = createContext(null)

export function AppProvider({ children }) {
  const [language, setLanguageState] = useState('en-IN')
  const [ttsProvider, setTtsProviderState] = useState('dhvaani')
  const [demoMode, setDemoMode] = useState(false)
  const [demoBannerDismissed, setDemoBannerDismissed] = useState(false)
  const [serviceStatus, setServiceStatus] = useState({
    ollama: false,
    stt: false,
    tts: false,
  })
  const [loadingSettings, setLoadingSettings] = useState(true)

  const refreshStatus = useCallback(async () => {
    const { data } = await getSettings()
    if (data) {
      setLanguageState(data.preferences?.language || 'en-IN')
      setTtsProviderState(data.preferences?.tts_provider || 'dhvaani')
      setServiceStatus(data.services || { ollama: false, stt: false, tts: false })
      setDemoMode(Boolean(data.demo_active))
    }
    setLoadingSettings(false)
  }, [])

  useEffect(() => {
    refreshStatus()
  }, [refreshStatus])

  const setLanguage = async (lang) => {
    setLanguageState(lang)
    await updateSettings({ language: lang })
  }

  const toggleDemoMode = async (enabled) => {
    await updateSettings({ demo_mode: enabled })
    await refreshStatus()
  }

  const setTtsProvider = async (provider) => {
    setTtsProviderState(provider)
    await updateSettings({ tts_provider: provider })
  }

  return (
    <AppContext.Provider
      value={{
        language,
        setLanguage,
        ttsProvider,
        setTtsProvider,
        demoMode,
        toggleDemoMode,
        demoBannerDismissed,
        dismissDemoBanner: () => setDemoBannerDismissed(true),
        serviceStatus,
        refreshStatus,
        loadingSettings,
      }}
    >
      {children}
    </AppContext.Provider>
  )
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used inside AppProvider')
  return ctx
}
