import { describe, expect, it } from 'vitest'
import { debtSince } from './debt-change'
import type { IouDeltas } from './ledger'

const opening = '2026-12-29'

type Extra = { kind?: string; reversedById?: string; beforeOpening?: 'included' | 'forgotten' }

/** Entries are written oldest first, as they were entered. */
function since(
  entries: [date: string, ars: number, extra?: Extra][],
  openingDate: string | null = opening,
) {
  const listed = entries
    .map(([date, ars, extra], index) => ({
      id: String(index),
      date,
      kind: extra?.kind ?? 'expense',
      reversedById: extra?.reversedById ?? null,
      beforeOpening: extra?.beforeOpening ?? null,
      ars,
    }))
    .reverse()
    .sort((a, b) => b.date.localeCompare(a.date))
  const deltaOf = ({ ars }: { ars: number }): IouDeltas => ({ ARS: ars, USD: 0, EUR: 0 })
  return debtSince(listed, deltaOf, openingDate).ARS
}

const start: [string, number, Extra] = [opening, 100, { kind: 'opening' }]

describe('debtSince', () => {
  it('is the opening while the debt never reached zero', () => {
    expect(since([start, ['2027-01-05', 50], ['2027-01-08', -120]])).toBeNull()
  })

  it('is the day the debt left zero', () => {
    expect(since([start, ['2027-01-10', -100], ['2027-01-12', 40]])).toBe('2027-01-12')
  })

  it('is the day the debt changed side', () => {
    expect(since([start, ['2027-01-15', -120]])).toBe('2027-01-15')
  })

  it('is the same day when it reached zero and came back that day', () => {
    expect(since([start, ['2027-01-20', -100], ['2027-01-20', 30]])).toBe('2027-01-20')
  })

  it('moves back when a later load shows the debt never reached zero', () => {
    const paid: [string, number][] = [
      ['2027-01-10', -100],
      ['2027-01-12', 40],
    ]
    expect(since([start, ...paid, ['2027-01-03', 25]])).toBeNull()
  })

  it('ignores a voided payment and its reversal', () => {
    expect(
      since([
        start,
        ['2027-01-10', -100, { reversedById: 'undo' }],
        ['2027-01-12', 40],
        ['2027-01-13', 100, { kind: 'reversal' }],
      ]),
    ).toBeNull()
  })

  it('is never a date before the opening', () => {
    expect(since([start, ['2026-12-01', -300, { beforeOpening: 'forgotten' }]])).toBeNull()
  })

  it('leaves out what the opening already had', () => {
    expect(since([start, ['2027-01-02', -100, { beforeOpening: 'included' }]])).toBeNull()
  })

  it('is the first day with debt when the opening had none', () => {
    expect(
      since([
        [opening, 0, { kind: 'opening' }],
        ['2027-01-04', 5],
      ]),
    ).toBe('2027-01-04')
  })

  it('is the day of the first entry without an opening', () => {
    expect(since([['2027-01-04', 5]], null)).toBe('2027-01-04')
  })
})
