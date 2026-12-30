import type { BalancesResponse } from '@finance-wolf/shared'
import { describe, expect, it } from 'vitest'
import { hasEur } from './eur'

const none: BalancesResponse = {
  provisional: false,
  iou: [{ currency: 'EUR', minor: 0 }],
  pool: [{ currency: 'ARS', minor: 100 }],
  accounts: [{ id: '1', code: 'C:Unreconciled:EUR', owner: 'C', currency: 'EUR', minor: 0 }],
  people: [{ person: 'C', currency: 'USD', minor: 100, poolMinor: 0, ownMinor: 100 }],
}

describe('hasEur', () => {
  it('is false while every amount in euros is zero', () => {
    expect(hasEur(none)).toBe(false)
  })

  it('ignores an account in euros whose balance is withheld', () => {
    const accounts: BalancesResponse['accounts'] = [
      { id: '1', code: 'C:Galicia:EUR', owner: 'C', currency: 'EUR', minor: null },
    ]

    expect(hasEur({ ...none, accounts })).toBe(false)
  })

  it.each<[string, Partial<BalancesResponse>]>([
    ['debt', { iou: [{ currency: 'EUR', minor: -1 }] }],
    ['common money', { pool: [{ currency: 'EUR', minor: 1 }] }],
    [
      'account',
      { accounts: [{ id: '1', code: 'C:Wallet:EUR', owner: 'C', currency: 'EUR', minor: 1 }] },
    ],
    ['person', { people: [{ person: 'D', currency: 'EUR', minor: 1, poolMinor: 0, ownMinor: 1 }] }],
  ])('is true with euros in a %s', (_, change) => {
    expect(hasEur({ ...none, ...change })).toBe(true)
  })
})
