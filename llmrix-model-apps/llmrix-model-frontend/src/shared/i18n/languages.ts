export type Language = 'zh-CN' | 'en' | 'ru' | 'es' | 'de' | 'ko' | 'ja'

interface LanguageOption {
  value: Language
  label: string
}

export const LANGUAGES: LanguageOption[] = [
  { value: 'en',    label: 'English' },
  { value: 'zh-CN', label: '中文' },
  { value: 'ru',    label: 'Русский' },
  { value: 'es',    label: 'Español' },
  { value: 'de',    label: 'Deutsch' },
  { value: 'ko',    label: '한국어' },
  { value: 'ja',    label: '日本語' },
]
