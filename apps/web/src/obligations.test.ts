import { describe, expect, it } from 'vitest'
import {
  allocationToRequest,
  currentPeriod,
  daysUntil,
  monthLabel,
  obligationIcon,
  parseShareMinor,
  paymentIouDelta,
  shortDate,
  shortMonthLabel,
  todayInBuenosAires,
  shiftPeriod,
  validatePaymentAmounts,
} from './obligations'

describe('obligation month helpers', () => {
  it('uses Buenos Aires local month without UTC date-only conversion', () => {
    expect(currentPeriod(new Date('2026-12-01T02:30:00.000Z'))).toBe('2026-11')
  })

  it('shifts periods across years', () => {
    expect(shiftPeriod('2026-12', 1)).toBe('2027-01')
    expect(shiftPeriod('2026-01', -1)).toBe('2025-12')
  })

  it('formats month labels in Spanish', () => {
    expect(monthLabel('2026-12')).toBe('Diciembre de 2026')
  })
})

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
  it('takes today from Buenos Aires', () => {
    expect(todayInBuenosAires(new Date('2026-12-01T02:30:00.000Z'))).toBe('2026-11-30')
  })

  it('counts calendar days across months, years and leap days', () => {
    expect(daysUntil('2026-12-29', '2026-12-27')).toBe(2)
    expect(daysUntil('2027-01-01', '2026-12-31')).toBe(1)
    expect(daysUntil('2028-03-01', '2028-02-28')).toBe(2)
    expect(daysUntil('2026-12-27', '2026-12-28')).toBe(-1)
  })

  it('formats short Spanish dates and months', () => {
    expect(shortDate('2026-12-05')).toBe('5 dic')
    expect(shortMonthLabel('2026-11')).toBe('Nov')
  })

  it('picks an icon from the label', () => {
    expect(obligationIcon('Luz · Coopersive')).toBe('zap')
    expect(obligationIcon('Sanitario')).toBe('drop')
    expect(obligationIcon('ARBA Inmobiliario')).toBe('landmark')
    expect(obligationIcon('ABL')).toBe('building')
    expect(obligationIcon('Monotributo')).toBe('briefcase')
  })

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
