import { describe, expect, it } from 'vitest'
import {
  allocationToRequest,
  currentPeriod,
  monthLabel,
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

  it('formats Spanish and English month labels', () => {
    expect(monthLabel('2026-12', 'es')).toContain('Diciembre')
    expect(monthLabel('2026-12', 'en')).toContain('December')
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
