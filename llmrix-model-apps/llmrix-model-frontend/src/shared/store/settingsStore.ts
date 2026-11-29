import { create } from 'zustand'
import type { Language } from '../i18n/languages'

const normalizeLanguage = (value: string | null): Language | null => {
  if (value === 'zh') return 'zh-CN'
  if (value === 'zh-CN' || value === 'en' || value === 'ru' || value === 'es' || value === 'de' || value === 'ko' || value === 'ja') {
    return value
  }
  return null
}

/** Insight / shared product default language when no preference is stored. */
const DEFAULT_LANGUAGE: Language = 'en'

const getInitialLanguage = (): Language => {
  const urlLang = normalizeLanguage(new URLSearchParams(window.location.search).get('lang'))
  if (urlLang) {
    localStorage.setItem('ui_language', urlLang)
    return urlLang
  }
  const stored = localStorage.getItem('ui_language')
  if (stored === 'zh') localStorage.setItem('ui_language', 'zh-CN')
  return normalizeLanguage(stored) || DEFAULT_LANGUAGE
}

interface SettingsState {
  language:        Language
  theme:           'light' | 'dark'
  setLanguage:         (lang: Language) => void
  setTheme:            (theme: 'light' | 'dark') => void
  init:                () => void
}

export const useSettingsStore = create<SettingsState>((set) => ({
  language:        getInitialLanguage(),
  theme:           (localStorage.getItem('theme') as 'light' | 'dark') || 'dark',

  setLanguage(lang) {
    set({ language: lang })
    localStorage.setItem('ui_language', lang)
    document.documentElement.lang = lang
    const nextUrl = new URL(window.location.href)
    nextUrl.searchParams.set('lang', lang)
    window.history.replaceState(
      window.history.state,
      '',
      `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`,
    )
  },

  setTheme(theme) {
    set({ theme })
    localStorage.setItem('theme', theme)
    document.documentElement.classList.toggle('dark', theme === 'dark')
  },

  init() {
    const { theme, language } = useSettingsStore.getState()
    document.documentElement.classList.toggle('dark', theme === 'dark')
    document.documentElement.lang = language

    window.addEventListener('popstate', () => {
      const urlLang = normalizeLanguage(new URLSearchParams(window.location.search).get('lang'))
      if (urlLang) {
        useSettingsStore.setState({ language: urlLang })
        localStorage.setItem('ui_language', urlLang)
        document.documentElement.lang = urlLang
      }
    })

  },
}))
