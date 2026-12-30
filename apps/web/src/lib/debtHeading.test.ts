import { describe, expect, it } from 'vitest'
import { debtHeadingKey } from './debtHeading'

describe('debtHeadingKey', () => {
  it('names pesos unless there is a debt in another currency', () => {
    const pesos = { currency: 'ARS', minor: 5 } as const
    expect(debtHeadingKey([])).toBe('balances.debtHeadingPesos')
    expect(debtHeadingKey([pesos, { currency: 'USD', minor: 0 }])).toBe('balances.debtHeadingPesos')
    expect(debtHeadingKey([pesos, { currency: 'USD', minor: -1 }])).toBe('balances.debtHeading')
  })
})
