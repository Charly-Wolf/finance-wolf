import { describe, expect, it } from 'vitest'
import { countByMonth, matchesMovement, movementsQuerySchema, pageMovements } from './movements'

type Entry = Parameters<typeof matchesMovement>[0]

const food = '00000000-0000-4000-8000-000000000001'
const rent = '00000000-0000-4000-8000-000000000002'
const none = { categoryIds: [], conceptIds: [] }

const entry = (overrides: Partial<Entry> = {}): Entry => ({
  id: 'a',
  date: '2026-11-15',
  kind: 'expense',
  description: 'Café y Ñandú',
  reversedById: null,
  allocations: [],
  ...overrides,
})

describe('matchesMovement', () => {
  it.each([
    ['nothing asked', {}, {}, true],
    ['a reversal', { kind: 'reversal' }, { voided: '1' }, false],
    ['a voided entry', { reversedById: 'r' }, {}, false],
    ['a voided entry asked for', { reversedById: 'r' }, { voided: '1' }, true],
    ['its year', {}, { period: '2026' }, true],
    ['its month', {}, { period: '2026-11' }, true],
    ['another month', {}, { period: '2026-12' }, false],
    ['its day', {}, { period: '2026-11-15' }, true],
    ['another day', {}, { period: '2026-11-14' }, false],
    ['another year', {}, { period: '2025' }, false],
    ['expenses', {}, { type: 'expense' }, true],
    ['income', {}, { type: 'income' }, false],
    ['income', { kind: 'income' }, { type: 'income' }, true],
    ['a transfer', { kind: 'transfer' }, { type: 'transfer' }, true],
    ['a purchase', { kind: 'fx' }, { type: 'fx' }, true],
    ['a settlement', { kind: 'settlement' }, { type: 'settlement' }, true],
    ['the opening', { kind: 'opening' }, { type: 'opening' }, true],
    ['another kind', { kind: 'fx' }, { type: 'transfer' }, false],
    ['part of the description, without accents', {}, { q: 'CAFE y nan' }, true],
    ['another description', {}, { q: 'gas' }, false],
  ] as const)('%s', (_, overrides, filter, expected) => {
    expect(matchesMovement(entry(overrides), filter, none)).toBe(expected)
  })

  it('keeps only the category or concept asked for', () => {
    const tags = { categoryIds: [food], conceptIds: [rent] }
    expect(matchesMovement(entry(), { category: food }, tags)).toBe(true)
    expect(matchesMovement(entry(), { category: rent }, tags)).toBe(false)
    expect(matchesMovement(entry(), { concept: rent }, tags)).toBe(true)
    expect(matchesMovement(entry(), { concept: food }, tags)).toBe(false)
  })
})

describe('matchesMovement by person', () => {
  const split = (carlos: number, daniela: number, currency: 'ARS' | 'USD' = 'ARS') => [
    { currency, person: 'C' as const, shareMinor: carlos },
    { currency, person: 'D' as const, shareMinor: daniela },
  ]
  const people = ['carlos', 'daniela', 'shared'] as const
  const listedUnder = (overrides: Partial<Entry>) =>
    people.filter((person) => matchesMovement(entry(overrides), { person }, none))

  it.each([
    ['only Carlos', { allocations: split(100, 0) }, ['carlos']],
    ['only Daniela', { allocations: split(0, 100) }, ['daniela']],
    ['both', { allocations: split(51, 50) }, ['shared']],
    ['shared income', { kind: 'income', allocations: split(-50, -50) }, ['shared']],
    [
      'a purchase, by its pesos',
      { kind: 'fx', allocations: [...split(100, 0), ...split(-1, 0, 'USD')] },
      ['carlos'],
    ],
    ['the opening, even with one currency', { kind: 'opening', allocations: split(100, 0) }, []],
    ['a transfer', { kind: 'transfer' }, []],
    ['a settlement', { kind: 'settlement' }, []],
  ])('%s', (_, overrides, expected) => {
    expect(listedUnder(overrides)).toEqual(expected)
  })
})

describe('pageMovements', () => {
  const entries = ['e', 'd', 'c', 'b', 'a'].map((id) => ({ id }))
  const ids = (page: ReturnType<typeof pageMovements<{ id: string }>>) =>
    page && { ids: page.items.map(({ id }) => id), next: page.nextCursor }

  it('walks the list without repeating or skipping', () => {
    const all = () => true
    expect(ids(pageMovements(entries, all, undefined, 2))).toEqual({ ids: ['e', 'd'], next: 'd' })
    expect(ids(pageMovements(entries, all, 'd', 2))).toEqual({ ids: ['c', 'b'], next: 'b' })
    expect(ids(pageMovements(entries, all, 'b', 2))).toEqual({ ids: ['a'], next: null })
  })

  it('counts only what matches, and has no next page after the last match', () => {
    const matches = ({ id }: { id: string }) => id === 'e' || id === 'c'
    expect(ids(pageMovements(entries, matches, undefined, 2))).toEqual({
      ids: ['e', 'c'],
      next: null,
    })
  })

  it('continues after an entry that no longer matches', () => {
    const matches = ({ id }: { id: string }) => id !== 'd'
    expect(ids(pageMovements(entries, matches, 'd', 2))).toEqual({ ids: ['c', 'b'], next: 'b' })
  })

  it('refuses a cursor that is not in the list', () => {
    expect(pageMovements(entries, () => true, 'z', 2)).toBeNull()
  })
})

describe('movementsQuerySchema', () => {
  it.each([
    {},
    { period: '2026' },
    { period: '2026-02-28' },
    { period: '2026-01', type: 'expense', category: food, q: 'gas', voided: '1' },
    { type: 'income', concept: rent, cursor: food },
  ])('accepts %o', (query) => {
    expect(movementsQuerySchema.safeParse(query).success).toBe(true)
  })

  it.each([
    { period: '2026-13' },
    { period: '26' },
    { period: '2026-02-30' },
    { type: 'other' },
    { type: 'reversal' },
    { category: food },
    { type: 'income', category: food },
    { type: 'expense', concept: rent },
    { voided: '0' },
    { cursor: 'x' },
    { unknown: '1' },
  ])('refuses %o', (query) => {
    expect(movementsQuerySchema.safeParse(query).success).toBe(false)
  })
})

describe('countByMonth (FW-136)', () => {
  it('counts each month by type, leaving out the voided', () => {
    const entries = [
      entry(),
      entry(),
      entry({ reversedById: 'r' }),
      entry({ kind: 'income' }),
      entry({ kind: 'fx' }),
      entry({ kind: 'transfer' }),
      entry({ kind: 'settlement' }),
      entry({ kind: 'opening', date: '2026-10-01' }),
      entry({ date: '2026-09-01', reversedById: 'r' }),
    ]

    expect(countByMonth(entries)).toEqual({
      '2026-11': { expense: 2, income: 1, fx: 1, other: 2 },
      '2026-10': { expense: 0, income: 0, fx: 0, other: 1 },
    })
  })
})
