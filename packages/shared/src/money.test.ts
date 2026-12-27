import { describe, expect, it } from 'vitest'
import { addMoney, money } from './money'

describe('money', () => {
  it('creates an amount from integer minor units', () => {
    expect(money(1050, 'ARS')).toEqual({ minor: 1050, currency: 'ARS' })
  })

  it('rejects non-integer amounts', () => {
    expect(() => money(10.5, 'ARS')).toThrow('integer')
  })
})

describe('addMoney', () => {
  it('sums amounts of the same currency', () => {
    expect(addMoney(money(1050, 'USD'), money(-50, 'USD'))).toEqual({
      minor: 1000,
      currency: 'USD',
    })
  })

  it('rejects mixed currencies', () => {
    expect(() => addMoney(money(100, 'ARS'), money(100, 'USD'))).toThrow('currency')
  })
})
