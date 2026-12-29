import { describe, expect, it } from 'vitest'
import { allocationToRequest, parseShareMinor, validatePaymentAmounts } from './obligations'

describe('payment form helpers', () => {
  it('converts suggested allocation and decimal inputs to request values', () => {
    expect(
      allocationToRequest({
        principal: '18798.43',
        interest: '286.33',
        extra: '',
        C: 9_542_38,
        D: 9_542_38,
      }),
    ).toEqual({
      amounts: [
        { kind: 'principal', amountMinor: 1_879_843 },
        { kind: 'interest', amountMinor: 28_633 },
      ],
      allocations: [
        { person: 'C', shareMinor: 9_542_38 },
        { person: 'D', shareMinor: 9_542_38 },
      ],
    })
  })

  it('rejects mismatch and missing amount', () => {
    expect(
      validatePaymentAmounts('100.00', '0.00', '', [
        { person: 'C', shareMinor: 5_000 },
        { person: 'D', shareMinor: 4_999 },
      ]),
    ).toBe(false)
    expect(
      validatePaymentAmounts('', '', '', [
        { person: 'C', shareMinor: 0 },
        { person: 'D', shareMinor: 0 },
      ]),
    ).toBe(false)
  })
})

describe('obligation display helpers', () => {
  it.each([
    ['', 0],
    ['0', 0],
    ['0,00', 0],
    ['50.01', 5_001],
    ['50,5', 5_050],
    ['-1', undefined],
    ['1.234', 123_400],
    ['1,234', undefined],
    ['abc', undefined],
  ])('reads the share %j as %s minor units', (value, expected) => {
    expect(parseShareMinor(value)).toBe(expected)
  })
})
