import { describe, expect, it } from 'vitest'
import { debtChange, debtTimeline } from './debt-change'

// Positive means Daniela owes Carlos.
describe('debtChange', () => {
  it.each([
    ['no change', 500, 0, undefined],
    ['a new debt', 0, 101, { type: 'up', debtor: 'D', minor: 101 }],
    ['a new debt of Carlos', 0, -101, { type: 'up', debtor: 'C', minor: 101 }],
    ['more of the same debt', 500, 100, { type: 'up', debtor: 'D', minor: 100 }],
    ["more of Carlos's debt", -500, -100, { type: 'up', debtor: 'C', minor: 100 }],
    ['part of a debt paid', 500, -101, { type: 'down', debtor: 'D', minor: 101 }],
    ["part of Carlos's debt paid", -500, 100, { type: 'down', debtor: 'C', minor: 100 }],
    ['the whole debt paid', 500, -500, { type: 'settled' }],
    ['past zero to Carlos', 500, -701, { type: 'flipped', debtor: 'C', minor: 201 }],
    ['past zero to Daniela', -500, 701, { type: 'flipped', debtor: 'D', minor: 201 }],
  ] as const)('%s', (_name, before, delta, expected) => {
    expect(debtChange(before, delta)).toEqual(expected)
  })
})

describe('debtTimeline', () => {
  type Entry = Parameters<typeof debtTimeline>[0][number] & { ars: number; usd?: number }
  const entry = (id: string, ars: number, overrides: Partial<Entry> = {}): Entry => ({
    id,
    ars,
    date: '2026-12-10',
    kind: 'expense',
    reversedById: null,
    beforeOpening: null,
    ...overrides,
  })
  const run = (listed: Entry[]) =>
    debtTimeline(listed, (item) => ({ ARS: item.ars, USD: item.usd ?? 0, EUR: 0 }))

  it('adds up in date order, from entries listed newest first', () => {
    const { before, total } = run([
      entry('late', -30, { date: '2026-12-20' }),
      entry('second', 20),
      entry('first', 100, { usd: 7 }),
    ])

    expect(before.get('first')?.ARS).toBe(0)
    expect(before.get('second')).toEqual({ ARS: 100, USD: 7, EUR: 0 })
    expect(before.get('late')?.ARS).toBe(120)
    expect(total).toEqual({ ARS: 90, USD: 7, EUR: 0 })
  })

  it('starts from the opening, also before entries that were missing from it', () => {
    const { before, total } = run([
      entry('opening', 500, { kind: 'opening', date: '2026-12-29' }),
      entry('forgotten', -100, { beforeOpening: 'forgotten', date: '2026-12-01' }),
    ])

    expect(before.get('opening')?.ARS).toBe(0)
    expect(before.get('forgotten')?.ARS).toBe(500)
    expect(total.ARS).toBe(400)
  })

  it('leaves out what does not count: voided, reversals and included', () => {
    const { total } = run([
      entry('voided', 100, { reversedById: 'undo' }),
      entry('undo', -100, { kind: 'reversal' }),
      entry('included', 40, { beforeOpening: 'included' }),
      entry('counts', 7),
    ])

    expect(total.ARS).toBe(7)
  })
})
