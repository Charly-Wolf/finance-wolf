import { describe, expect, it } from 'vitest'
import { createI18nInstance } from '../i18n'
import { debtPhrase } from './debtWording'

const { t } = createI18nInstance().global

describe('debtPhrase', () => {
  // Another currency may still be owed, so a paid debt names its own.
  it.each([
    ['ARS', 'Quedan al día en pesos'],
    ['USD', 'Quedan al día en dólares'],
    ['EUR', 'Quedan al día en euros'],
  ] as const)('says which debt in %s is settled', (currency, text) => {
    expect(debtPhrase(t, 'C', 100, -100, currency)).toEqual({ text, tone: 'down' })
  })
})
