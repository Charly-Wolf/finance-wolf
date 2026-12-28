import { createI18n } from 'vue-i18n'
import es from './locales/es.json'

export function createI18nInstance() {
  return createI18n({
    legacy: false,
    locale: 'es',
    messages: { es },
  })
}
