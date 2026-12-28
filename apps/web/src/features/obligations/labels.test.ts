import { describe, expect, it } from 'vitest'
import { createI18nInstance } from '../../i18n'
import { accountLabel, dueLabel, moneyLabel } from './labels'

const { t } = createI18nInstance().global

describe('obligation labels', () => {
  it('words the due date by status', () => {
    expect(dueLabel(t, { status: 'open', dueDate: '2026-12-21' })).toBe('Vence 21 dic')
    expect(dueLabel(t, { status: 'overdue', dueDate: '2026-12-21' })).toContain('21 dic')
    expect(dueLabel(t, { status: 'overdue', dueDate: '2026-12-21' })).not.toContain('Vence ')
  })

  it('formats an amount, or says it is pending', () => {
    expect(moneyLabel(t, 10_001, 'ARS')).toMatch(/\$\s100,01/)
    expect(moneyLabel(t, null, 'ARS')).toBe(t('obligations.amountPending'))
  })

  it('names known accounts and falls back to the code', () => {
    expect(accountLabel(t, 'P:BancoNacion:ARS')).toBe('Cuenta común')
    expect(accountLabel(t, 'D:BancoNacion:USD:Daniela')).toBe('Banco Nación de Daniela')
    expect(accountLabel(t, 'X:Unknown:ARS')).toBe('X:Unknown:ARS')
  })
})
