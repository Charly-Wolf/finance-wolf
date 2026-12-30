import { describe, expect, it } from 'vitest'
import { commonPesos, personParts, type PersonPart } from './personAmounts'

const row = (
  person: 'C' | 'D',
  currency: PersonPart['currency'],
  minor: number,
  poolMinor = 0,
): PersonPart => ({ person, currency, minor, poolMinor, ownMinor: 0 })

describe('personParts', () => {
  it('gives zeros for what is missing, and euros only when there are any', () => {
    expect(personParts([], 'D').ars).toEqual(row('D', 'ARS', 0))
    expect(personParts([], 'D').foreign).toEqual([row('D', 'USD', 0)])
    const euros = row('D', 'EUR', -5)
    expect(personParts([euros], 'D').foreign).toEqual([row('D', 'USD', 0), euros])
    expect(personParts([euros], 'C').foreign).toHaveLength(1)
  })
})

describe('commonPesos', () => {
  it('adds both halves up, whatever the debt is', () => {
    expect(commonPesos([row('C', 'ARS', 81, 51), row('D', 'ARS', 20, 50)])).toBe(101)
  })
})
