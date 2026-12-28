import { splitPoolAmount } from './ledger'
import { describe, expect, it } from 'vitest'
import {
  calculateObligationAllocation,
  generateObligationOccurrences,
  payObligationRequestSchema,
  responsibleForPeriod,
  scheduleSchema,
  skipObligationRequestSchema,
  suggestRotationSplit,
} from './obligations'

describe('scheduleSchema', () => {
  it.each([
    { type: 'monthly', dueDay: 21 },
    { type: 'bimonthly', dueDay: 10, startMonth: 2 },
    { type: 'annual', dueMonth: 6, dueDay: 20 },
    { type: 'installments', dueDates: ['2026-01-10', '2026-02-10'] },
  ])('accepts a valid $type schedule', (schedule) => {
    expect(scheduleSchema.safeParse(schedule).success).toBe(true)
  })

  it.each([
    { type: 'monthly', dueDay: 32 },
    { type: 'bimonthly', dueDay: 0, startMonth: 2 },
    { type: 'annual', dueMonth: 13, dueDay: 20 },
    { type: 'installments', dueDates: [] },
    { type: 'installments', dueDates: ['2026-02-30'] },
  ])('rejects invalid schedule %#', (schedule) => {
    expect(scheduleSchema.safeParse(schedule).success).toBe(false)
  })
})

describe('generateObligationOccurrences', () => {
  it('generates monthly dates and clamps to the last day of shorter months', () => {
    expect(
      generateObligationOccurrences({ type: 'monthly', dueDay: 31 }, '2026-01-01', null, '2026-04'),
    ).toEqual([
      { period: '2026-01', dueDate: '2026-01-31' },
      { period: '2026-02', dueDate: '2026-02-28' },
      { period: '2026-03', dueDate: '2026-03-31' },
      { period: '2026-04', dueDate: '2026-04-30' },
    ])
  })

  it('handles leap years without JS Date-only arithmetic', () => {
    expect(
      generateObligationOccurrences(
        { type: 'monthly', dueDay: 29 },
        '2028-02-01',
        '2028-02-29',
        '2028-02',
      ),
    ).toEqual([{ period: '2028-02', dueDate: '2028-02-29' }])
  })

  it('generates bimonthly occurrences from the start month', () => {
    expect(
      generateObligationOccurrences(
        { type: 'bimonthly', dueDay: 10, startMonth: 2 },
        '2026-01-01',
        null,
        '2026-07',
      ),
    ).toEqual([
      { period: '2026-02', dueDate: '2026-02-10' },
      { period: '2026-04', dueDate: '2026-04-10' },
      { period: '2026-06', dueDate: '2026-06-10' },
    ])
  })

  it('generates annual occurrences inside the active range', () => {
    expect(
      generateObligationOccurrences(
        { type: 'annual', dueMonth: 6, dueDay: 20 },
        '2025-07-01',
        '2027-01-01',
        '2027-12',
      ),
    ).toEqual([{ period: '2026-06', dueDate: '2026-06-20' }])
  })

  it('returns installment dates in order', () => {
    expect(
      generateObligationOccurrences(
        {
          type: 'installments',
          dueDates: ['2026-03-12', '2026-01-12', '2026-02-12'],
        },
        null,
        null,
        '2026-02',
      ),
    ).toEqual([
      { period: '2026-01', dueDate: '2026-01-12' },
      { period: '2026-02', dueDate: '2026-02-12' },
    ])
  })
})

describe('responsibleForPeriod', () => {
  it('alternates from Daniela in December 2026 in both directions', () => {
    expect(responsibleForPeriod('2026-11', '2026-12', 'D')).toBe('C')
    expect(responsibleForPeriod('2026-12', '2026-12', 'D')).toBe('D')
    expect(responsibleForPeriod('2027-01', '2026-12', 'D')).toBe('C')
    expect(responsibleForPeriod('2027-02', '2026-12', 'D')).toBe('D')
  })

  it('uses an explicit frozen rotation row when present', () => {
    expect(responsibleForPeriod('2027-01', '2026-12', 'D', { '2027-01': 'D' })).toBe('D')
  })
})

describe('calculateObligationAllocation', () => {
  it.each([
    ['shared', 10_001, { C: 5_001, D: 5_000 }, 'C'],
    ['carlos', 10_001, { C: 10_001, D: 0 }, 'C'],
    ['daniela', 10_001, { C: 0, D: 10_001 }, 'C'],
    ['rotation', 10_001, { C: 10_001, D: 0 }, 'C'],
    ['rotation', 10_001, { C: 0, D: 10_001 }, 'D'],
  ] as const)('calculates %s allocation', (rule, total, expected, responsible) => {
    expect(calculateObligationAllocation(total, rule, responsible, null)).toEqual(expected)
  })

  it('uses fixed integer shares for split templates', () => {
    expect(
      calculateObligationAllocation(10_000, 'split', 'C', {
        C: 2_500,
        D: 7_500,
      }),
    ).toEqual({ C: 2_500, D: 7_500 })
  })
})

describe('payObligationRequestSchema', () => {
  const request = {
    id: '00000000-0000-4000-8000-000000000400',
    date: '2026-12-28',
    description: 'Sierra water',
    fundingAccountId: '00000000-0000-4000-8000-000000000401',
    amounts: [
      { kind: 'principal', amountMinor: 1_872_354 },
      { kind: 'interest', amountMinor: 7_489 },
    ],
    allocations: [
      { person: 'C', shareMinor: 939_922 },
      { person: 'D', shareMinor: 939_921 },
    ],
  }

  it('accepts the shown allocation and positive components', () => {
    expect(payObligationRequestSchema.safeParse(request).success).toBe(true)
  })

  it('rejects an allocation that does not match the components', () => {
    expect(
      payObligationRequestSchema.safeParse({
        ...request,
        allocations: [
          { person: 'C', shareMinor: 939_922 },
          { person: 'D', shareMinor: 939_920 },
        ],
      }).success,
    ).toBe(false)
  })
})

describe('skipObligationRequestSchema', () => {
  it('accepts an optional note and rejects unknown fields', () => {
    expect(
      skipObligationRequestSchema.safeParse({
        id: '00000000-0000-4000-8000-000000000450',
        note: 'Duplicate',
      }).success,
    ).toBe(true)
    expect(
      skipObligationRequestSchema.safeParse({
        id: '00000000-0000-4000-8000-000000000451',
        unknown: true,
      }).success,
    ).toBe(false)
  })
})

describe('rotation split from the paying account', () => {
  it.each([
    ['P', 'C', { C: 5_001, D: 5_000 }, 0],
    ['P', 'D', { C: 5_001, D: 5_000 }, 0],
    ['P', null, { C: 5_001, D: 5_000 }, 0],
    ['C', 'C', { C: 10_001, D: 0 }, 0],
    ['C', 'D', { C: 0, D: 10_001 }, 10_001],
    ['C', null, { C: 5_001, D: 5_000 }, 5_000],
    ['D', 'C', { C: 10_001, D: 0 }, -10_001],
    ['D', 'D', { C: 0, D: 10_001 }, 0],
    ['D', null, { C: 5_001, D: 5_000 }, -5_001],
  ] as const)('paid from %s on turn %s', (payer, turn, expected, iou) => {
    const split = suggestRotationSplit(10_001, payer, turn)
    expect(split).toEqual(expected)

    // Carlos's economic assets move by his account, or his half of the pool.
    const carlosAssets =
      payer === 'C' ? -10_001 : payer === 'D' ? 0 : -splitPoolAmount(10_001).carlosMinor
    expect(0 - carlosAssets - split.C).toBe(iou)
  })
})
