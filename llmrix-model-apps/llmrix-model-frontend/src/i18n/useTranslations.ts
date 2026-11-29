import { useSettingsStore } from '@llmrix/shared/store/settingsStore'
import type { ModelsLocale } from './locales/zh-CN'
import { translations } from './translations'

export function useTranslations<Section extends keyof ModelsLocale>(section: Section): ModelsLocale[Section] {
  return useSettingsStore(state => (translations[state.language] ?? translations.en)[section])
}
