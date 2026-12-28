import { describe, expect, it } from 'vitest'
import { generateObligationOccurrences, responsibleForPeriod, scheduleSchema } from './obligations'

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
