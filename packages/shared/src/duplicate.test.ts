import { describe, expect, it } from 'vitest'
import { findDuplicate } from './duplicate'
import { buildPreset } from './ledger'
import type { ListedTransaction, PresetTransactionRequest } from './transaction-schemas'

// Invented amounts and accounts.
const expense: PresetTransactionRequest = {
  id: 'new',
  date: '2027-03-02',
  description: 'Luz',
  preset: 'shared',
  amountMinor: 10_000,
  currency: 'ARS',
  fundingAccountId: 'pool',
  categoryAccountId: 'light',
}
const income: PresetTransactionRequest = {
  id: 'new',
  date: '2027-03-02',
  description: 'Alquiler',
  preset: 'shared-income',
  amountMinor: 10_000,
  currency: 'ARS',
  receivingAccountId: 'pool',
  incomeAccountId: 'rent',
}
const transfer: PresetTransactionRequest = {
  id: 'new',
  date: '2027-03-02',
  description: 'Gastos',
  preset: 'pool-to-me',
  amountMinor: 10_000,
  currency: 'ARS',
  poolAccountId: 'pool',
  recipientAccountId: 'mine',
}
const purchase = {
  id: 'new',
  date: '2027-03-02',
  description: 'Compra USD',
  fxRate: '1000',
  fxSource: 'Banco Nación',
  preset: 'usd-carlos',
  arsMinor: 100_000,
  usdMinor: 100,
  poolArsAccountId: 'pool',
  carlosUsdAccountId: 'usd-c',
  fxArsAccountId: 'fx-ars',
  fxUsdAccountId: 'fx-usd',
} satisfies PresetTransactionRequest

function stored(
  request: PresetTransactionRequest,
  extra: Partial<ListedTransaction> = {},
): ListedTransaction {
  const { postings, allocations } = buildPreset(request)
  const kinds = { 'shared-income': 'income', 'pool-to-me': 'transfer', 'pool-to-her': 'transfer' }
  return {
    id: 'old',
    date: request.date,
    kind: request.preset.startsWith('usd-')
      ? 'fx'
      : ((kinds[request.preset as keyof typeof kinds] ?? 'expense') as ListedTransaction['kind']),
    description: request.description,
    fxRate: null,
    fxSource: null,
    instanceId: null,
    reversesId: null,
    reversedById: null,
    beforeOpening: null,
    finalized: true,
    createdBy: 'C',
    createdAt: '2027-03-01T00:00:00Z',
    postings: [...postings],
    allocations: [...allocations],
    ...extra,
  }
}

describe('findDuplicate', () => {
  it.each([
    ['expense', expense],
    ['income', income],
    ['transfer', transfer],
    ['dollar purchase', purchase],
  ])('finds an equal %s', (_, request) => {
    expect(findDuplicate(request, [stored(request)])?.id).toBe('old')
  })

  it.each([
    ['2027-02-27', 'old'],
    ['2027-03-05', 'old'],
    ['2027-02-26', undefined],
    ['2027-03-06', undefined],
  ])('looks 3 days around: %s', (date, found) => {
    expect(findDuplicate(expense, [stored(expense, { date })])?.id).toBe(found)
  })

  it('crosses a year and a leap day', () => {
    const newYear = { ...expense, date: '2027-01-01' }
    expect(findDuplicate(newYear, [stored(expense, { date: '2026-12-29' })])).toBeDefined()
    const march = { ...expense, date: '2028-03-02' }
    expect(findDuplicate(march, [stored(expense, { date: '2028-02-28' })])).toBeDefined()
    expect(findDuplicate(march, [stored(expense, { date: '2028-02-27' })])).toBeUndefined()
  })

  it('asks even with another category, concept, split or description', () => {
    const other = { ...expense, preset: 'mine', categoryAccountId: 'gas', description: 'Gas' }
    expect(findDuplicate(expense, [stored(other as PresetTransactionRequest)])).toBeDefined()
    expect(findDuplicate(income, [stored({ ...income, incomeAccountId: 'x' })])).toBeDefined()
  })

  it('asks about a purchase whoever the dollars are for', () => {
    const hers = { ...purchase, preset: 'usd-daniela', danielaUsdAccountId: 'usd-d' } as const
    // Only the keys of her purchase.
    const request = { ...hers, carlosUsdAccountId: undefined } as unknown as typeof hers
    expect(findDuplicate(purchase, [stored(request)])).toBeDefined()
  })

  it.each([
    ['amount', { ...expense, amountMinor: 10_001 }],
    ['currency', { ...expense, currency: 'USD' }],
    ['account', { ...expense, fundingAccountId: 'mine' }],
    ['kind', income],
  ] as const)('ignores another %s', (_, other) => {
    expect(findDuplicate(expense, [stored(other)])).toBeUndefined()
  })

  it('tells transfers to each one apart', () => {
    const hers = { ...transfer, preset: 'pool-to-her', recipientAccountId: 'hers' } as const
    expect(findDuplicate(transfer, [stored(hers)])).toBeUndefined()
  })

  it('tells purchases of other amounts of dollars apart', () => {
    expect(findDuplicate(purchase, [stored({ ...purchase, usdMinor: 101 })])).toBeUndefined()
  })

  it('ignores voided entries and the entries of this same save', () => {
    expect(findDuplicate(expense, [stored(expense, { reversedById: 'r' })])).toBeUndefined()
    expect(findDuplicate(expense, [stored(expense, { kind: 'reversal' })])).toBeUndefined()
    expect(findDuplicate(expense, [stored(expense)], 'old')).toBeUndefined()
  })

  it('shows the closest in date', () => {
    const entries = [
      stored(expense, { id: 'far', date: '2027-02-28' }),
      stored(expense, { id: 'near', date: '2027-03-03' }),
    ]
    expect(findDuplicate(expense, entries)?.id).toBe('near')
  })
})
