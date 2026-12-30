import { describe, expect, it } from 'vitest'
import { suggestedDescription } from './suggestedDescription'

const day = '2026-12-05'

describe('suggestedDescription', () => {
  it.each([
    ['P:Rent-Ezeiza2', 'rent'],
    ['P:Pension', 'pension'],
    ['P:BankInterest', 'interest'],
    ['Expense:d2795da3-6f25-4826-a9cf-664b10ca8a08', 'lawn'],
    ['P:Sierra:Coop-Electric', 'electricity'],
    ['P:Sierra:Water', 'water'],
    ['P:Sierra:Muni', 'abl'],
    ['C:Ezeiza:Municipal', 'municipal'],
    ['C:Tax:Monotributo', 'monotributo'],
    ['Expense:Phone', 'phone'],
    ['Expense:BankFees', 'bankFees'],
  ])('suggests %s with its month, also in dollars', (code, key) => {
    expect(suggestedDescription(code, day)).toEqual({ key, period: '12/26' })
    expect(suggestedDescription(`${code}:USD`, day)).toEqual({ key, period: '12/26' })
  })

  it.each([
    ['P:Sierra:ARBA', 'arbaSierra'],
    ['C:ARBA', 'arbaEzeiza'],
  ])('suggests %s with its year, as it is paid yearly', (code, key) => {
    expect(suggestedDescription(code, day)).toEqual({ key, period: '2026' })
  })

  it('suggests nothing for the rest, or without a date', () => {
    expect(suggestedDescription('Expense:Travel', day)).toBeUndefined()
    expect(
      suggestedDescription('Expense:35634247-f91f-468b-a8fb-bc88e09aa3d1', day),
    ).toBeUndefined()
    expect(suggestedDescription(undefined, day)).toBeUndefined()
    expect(suggestedDescription('P:Pension', '')).toBeUndefined()
  })
})
