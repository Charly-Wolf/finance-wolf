import { describe, expect, it } from 'vitest'
import { commonPesos, debtsOverPart, personParts, type PersonPart } from './personAmounts'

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

describe('debtsOverPart', () => {
  it('names who owes more than their part, in each currency', () => {
    const people = [
      row('C', 'ARS', 110, 50),
      row('D', 'ARS', -10, 50),
      { ...row('C', 'USD', -5), ownMinor: 20 },
      { ...row('D', 'USD', 65), ownMinor: 40 },
    ]
    expect(debtsOverPart(people)).toEqual([
      { person: 'D', currency: 'ARS' },
      { person: 'C', currency: 'USD' },
    ])
  })

  it('says nothing when the debt takes the whole part, or the account itself is below zero', () => {
    expect(debtsOverPart([row('C', 'ARS', 100, 50), row('D', 'ARS', 0, 50)])).toEqual([])
    expect(debtsOverPart([row('C', 'ARS', -50, -50), row('D', 'ARS', -50, -50)])).toEqual([])
  })

  it('still names who owes when the account is below zero too', () => {
    expect(debtsOverPart([row('C', 'ARS', 450, -50), row('D', 'ARS', -550, -50)])).toEqual([
      { person: 'D', currency: 'ARS' },
    ])
  })
})
