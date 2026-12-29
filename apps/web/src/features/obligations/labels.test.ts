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
    expect(accountLabel(t, 'P:BancoNacion:ARS', 'C')).toBe('Cuenta común')
    expect(accountLabel(t, 'D:BancoNacion:USD:Daniela', 'C')).toBe('Banco Nación de Daniela')
    expect(accountLabel(t, 'X:Unknown:ARS', 'C')).toBe('X:Unknown:ARS')
  })
  it('words "Mi" accounts from the viewer side', () => {
    expect(accountLabel(t, 'C:Galicia:ARS', 'D')).toBe('Galicia de Carlos')
    expect(accountLabel(t, 'D:BancoNacion:USD:Daniela', 'D')).toBe('Mi Banco Nación')
    expect(accountLabel(t, 'P:BancoNacion:ARS', 'D')).toBe('Cuenta común')
  })
})
