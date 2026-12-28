import { describe, expect, it } from 'vitest'
import {
  allocationToRequest,
  parseShareMinor,
  paymentIouDelta,
  validatePaymentAmounts,
} from './obligations'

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
    ['1.234', undefined],
    ['abc', undefined],
  ])('reads the share %j as %s minor units', (value, expected) => {
    expect(parseShareMinor(value)).toBe(expected)
  })
})

describe('payment IOU effect', () => {
  // Positive means Daniela owes Carlos. Cases from docs/technical-plan.md §1.2.
  it.each([
    ['shared bill from the pool', 'P', 10_000, 5_000, 0],
    ['shared bill paid by Carlos', 'C', 10_000, 5_000, 5_000],
    ['shared bill paid by Daniela', 'D', 10_000, 5_000, -5_000],
    ["Daniela's bill paid by Carlos", 'C', 10_000, 0, 10_000],
    ["Carlos's month from the pool", 'P', 10_000, 10_000, -5_000],
    ["Daniela's month from the pool", 'P', 10_000, 0, 5_000],
    ['odd shared bill from the pool', 'P', 10_001, 5_001, 0],
    ["odd Carlos's month from the pool", 'P', 10_001, 10_001, -5_000],
  ] as const)('%s', (_name, owner, total, carlos, expected) => {
    const delta = paymentIouDelta(
      { id: 'funding', owner, currency: 'ARS' },
      {
        amounts: [
          { kind: 'principal', amountMinor: total - 1 },
          { kind: 'interest', amountMinor: 1 },
        ],
        allocations: [
          { person: 'C', shareMinor: carlos },
          { person: 'D', shareMinor: total - carlos },
        ],
      },
    )
    expect(delta === undefined ? delta : delta + 0).toBe(expected)
  })

  it('has no effect to show while the shares do not match the total', () => {
    expect(
      paymentIouDelta(
        { id: 'funding', owner: 'P', currency: 'ARS' },
        {
          amounts: [{ kind: 'principal', amountMinor: 100 }],
          allocations: [
            { person: 'C', shareMinor: 50 },
            { person: 'D', shareMinor: 49 },
          ],
        },
      ),
    ).toBeUndefined()
  })
})
