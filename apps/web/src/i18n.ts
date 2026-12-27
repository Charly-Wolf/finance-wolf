import { createI18n } from 'vue-i18n'
import en from './locales/en.json'
import es from './locales/es.json'

export const locales = ['es', 'en'] as const
export type Locale = (typeof locales)[number]

function storedLocale(): Locale {
  const value = localStorage.getItem('locale')
  return locales.find((locale) => locale === value) ?? 'es'
}

export function createI18nInstance() {
  return createI18n({
    legacy: false,
    locale: storedLocale(),
    fallbackLocale: 'en',
    messages: { es, en },
  })
}
