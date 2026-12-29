import { describe, expect, it } from 'vitest'
import { buildSettlementRequest, settlementDirection } from './balances'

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

  it('carries the answer about an earlier date', () => {
    const openingId = '00000000-0000-4000-8000-000000000900'
    expect(
      buildSettlementRequest({ ...base, iouMinor: 100, beforeOpening: 'forgotten', openingId }),
    ).toMatchObject({ beforeOpening: 'forgotten', openingId })
  })

  it('records Carlos paying Daniela when Carlos owes Daniela', () => {
    expect(buildSettlementRequest({ ...base, iouMinor: -100 })).toMatchObject({
      preset: 'settlement',
      fromAccountId: base.carlosAccountId,
      toAccountId: base.danielaAccountId,
    })
  })
})
