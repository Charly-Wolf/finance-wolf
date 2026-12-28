import { describe, expect, it } from 'vitest'
import {
  currentPeriod,
  daysUntil,
  monthBounds,
  monthLabel,
  shiftPeriod,
  shortDate,
  shortMonthLabel,
  todayInBuenosAires,
  previousDay,
} from './dates'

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

describe('date helpers', () => {
  it('takes today from Buenos Aires', () => {
    expect(todayInBuenosAires(new Date('2026-12-01T02:30:00.000Z'))).toBe('2026-11-30')
  })

  it('steps back one day across months, years and leap days', () => {
    expect(previousDay('2026-12-28')).toBe('2026-12-27')
    expect(previousDay('2027-01-01')).toBe('2026-12-31')
    expect(previousDay('2028-03-01')).toBe('2028-02-29')
    expect(previousDay('2026-10-10')).toBe('2026-10-09')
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
})

describe('monthBounds', () => {
  it.each([
    ['2026-01', '2026-01-31'],
    ['2026-02', '2026-02-28'],
    ['2028-02', '2028-02-29'],
    ['2100-02', '2100-02-28'],
    ['2000-02', '2000-02-29'],
    ['2026-04', '2026-04-30'],
    ['2026-12', '2026-12-31'],
  ])('covers %s', (period, to) => {
    expect(monthBounds(period)).toEqual({ from: `${period}-01`, to })
  })
})
