import { describe, expect, it } from 'vitest'
import { pulseResponseSchema } from './pulse'

const validPulse = {
  period: '2026-12',
  month: { total: 3, paid: 1, dueSoon: 1, overdue: 1 },
  balances: {
    provisional: true,
    iou: [
      { currency: 'ARS', minor: 12_345 },
      { currency: 'USD', minor: 0 },
      { currency: 'EUR', minor: 0 },
    ],
    pool: [
      { currency: 'ARS', minor: 100_000 },
      { currency: 'USD', minor: 0 },
      { currency: 'EUR', minor: 0 },
    ],
    people: [
      { person: 'C', currency: 'ARS', minor: 62_345, poolMinor: 50_000, ownMinor: 0 },
      { person: 'D', currency: 'ARS', minor: 37_655, poolMinor: 50_000, ownMinor: 0 },
    ],
  },
  nextDue: [
    {
      id: '00000000-0000-4000-8000-000000000700',
      period: '2026-12',
      dueDate: '2026-12-27',
      expectedMinor: 10_000,
      currency: 'ARS',
      responsible: 'C',
      allocationRule: 'shared',
      note: null,
      property: { code: 'sierra', name: 'Sierra' },
      biller: { code: 'biller', name: 'Biller', portalUrl: null },
      label: 'Water',
      reference: null,
      suggestedAllocation: { C: 5_000, D: 5_000 },
      status: 'overdue',
      resolution: null,
    },
  ],
}

describe('pulseResponseSchema', () => {
  it('accepts the five-second M2 dashboard contract', () => {
    expect(pulseResponseSchema.parse(validPulse)).toEqual(validPulse)
  })

  it('rejects skipped obligations in nextDue', () => {
    const invalid = {
      ...validPulse,
      nextDue: [{ ...validPulse.nextDue[0], status: 'skipped' }],
    }

    expect(pulseResponseSchema.safeParse(invalid).success).toBe(false)
  })

  it('limits nextDue to three obligations', () => {
    const invalid = {
      ...validPulse,
      nextDue: [
        validPulse.nextDue[0],
        validPulse.nextDue[0],
        validPulse.nextDue[0],
        validPulse.nextDue[0],
      ],
    }

    expect(pulseResponseSchema.safeParse(invalid).success).toBe(false)
  })
})
