import type { Language } from '@llmrix/shared/i18n/languages'
import type { ModelsLocale } from './locales/zh-CN'
import { zh } from './locales/zh-CN'
import { en } from './locales/en'

export const translations: Record<Language, ModelsLocale> = {
  'zh-CN': zh,
  en,
  ru: en,
  es: en,
  de: en,
  ko: en,
  ja: en,
}
