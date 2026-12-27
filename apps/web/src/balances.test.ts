import { describe, expect, it } from 'vitest'
import type { Currency } from '@finance-wolf/shared'
import { buildSettlementRequest, formatMoneyMinor, settlementDirection } from './balances'

describe('formatMoneyMinor', () => {
  it.each<[string, number, Currency, string]>([
    ['es-AR', 8_500_025, 'ARS', '$ 85.000,25'],
    ['es-AR', -75, 'USD', '-US$ 0,75'],
    ['en-US', 0, 'EUR', '€0.00'],
  ])('formats %s money from integer minor units', (locale, minor, currency, expected) => {
    expect(formatMoneyMinor(minor, currency, locale).replace(/\s/g, ' ')).toBe(
      expected.replace(/\s/g, ' '),
    )
  })
})

describe('settlementDirection', () => {
  it.each([
    [10, 'd-to-c'],
    [-10, 'c-to-d'],
    [0, 'settled'],
  ] as const)('maps IOU %s to %s', (minor, expected) => {
    expect(settlementDirection(minor)).toBe(expected)
  })
})

describe('buildSettlementRequest', () => {
  const base = {
    id: '00000000-0000-4000-8000-000000000200',
    date: '2026-12-28',
    description: 'Settlement',
    amountMinor: 100,
    currency: 'ARS' as const,
    carlosAccountId: '00000000-0000-4000-8000-000000000201',
    danielaAccountId: '00000000-0000-4000-8000-000000000202',
  }

  it('records Daniela paying Carlos when Daniela owes Carlos', () => {
    expect(buildSettlementRequest({ ...base, iouMinor: 100 })).toMatchObject({
      preset: 'settlement',
      fromAccountId: base.danielaAccountId,
      toAccountId: base.carlosAccountId,
    })
  })

  it('records Carlos paying Daniela when Carlos owes Daniela', () => {
    expect(buildSettlementRequest({ ...base, iouMinor: -100 })).toMatchObject({
      preset: 'settlement',
      fromAccountId: base.carlosAccountId,
      toAccountId: base.danielaAccountId,
    })
  })
})
