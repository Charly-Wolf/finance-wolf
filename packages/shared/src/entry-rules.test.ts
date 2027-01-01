import { describe, expect, it } from 'vitest'
import { openingProblem, presetProblem, type CodedAccount } from './entry-rules'
import { buildOpening, type TransactionPresetInput } from './ledger'

const list: CodedAccount[] = [
  { id: 'pool', code: 'P:BancoNacion:ARS', kind: 'asset', owner: 'P', currency: 'ARS' },
  { id: 'carlos', code: 'C:Galicia:ARS', kind: 'asset', owner: 'C', currency: 'ARS' },
  { id: 'daniela', code: 'D:Unreconciled:ARS', kind: 'asset', owner: 'D', currency: 'ARS' },
  { id: 'carlosUsd', code: 'C:BancoNacion:USD:Carlos', kind: 'asset', owner: 'C', currency: 'USD' },
  {
    id: 'danielaUsd',
    code: 'D:BancoNacion:USD:Daniela',
    kind: 'asset',
    owner: 'D',
    currency: 'USD',
  },
  { id: 'water', code: 'P:Sierra:Water', kind: 'expense', currency: 'ARS' },
  { id: 'pension', code: 'P:Pension', kind: 'income', currency: 'ARS' },
  { id: 'ownRent', code: 'C:Rent-Apartment', kind: 'income', currency: 'ARS' },
  { id: 'fxArs', code: 'FX:ARS', kind: 'fx', currency: 'ARS' },
  { id: 'fxUsd', code: 'FX:USD', kind: 'fx', currency: 'USD' },
  { id: 'eqArs', code: 'Equity:Opening:ARS', kind: 'equity', currency: 'ARS' },
  { id: 'eqUsd', code: 'Equity:Opening:USD', kind: 'equity', currency: 'USD' },
]
const accounts = new Map(list.map((account) => [account.id, account]))

const money = { amountMinor: 100, currency: 'ARS' } as const
const expense = {
  preset: 'shared',
  ...money,
  fundingAccountId: 'pool',
  categoryAccountId: 'water',
} as const
const income = {
  preset: 'shared-income',
  ...money,
  receivingAccountId: 'pool',
  incomeAccountId: 'pension',
} as const
const toMe = {
  preset: 'pool-to-me',
  ...money,
  poolAccountId: 'pool',
  recipientAccountId: 'carlos',
} as const
const settlement = {
  preset: 'settlement',
  ...money,
  fromAccountId: 'carlos',
  toAccountId: 'daniela',
} as const
const purchase = {
  preset: 'usd-half',
  arsMinor: 140_000,
  usdMinor: 100,
  poolArsAccountId: 'pool',
  carlosUsdAccountId: 'carlosUsd',
  danielaUsdAccountId: 'danielaUsd',
  fxArsAccountId: 'fxArs',
  fxUsdAccountId: 'fxUsd',
} as const

const withdrawal = {
  preset: 'usd-carlos-rest-daniela',
  withdrawnMinor: 280_000,
  arsMinor: 140_000,
  usdMinor: 100,
  poolArsAccountId: 'pool',
  danielaArsAccountId: 'daniela',
  carlosUsdAccountId: 'carlosUsd',
  fxArsAccountId: 'fxArs',
  fxUsdAccountId: 'fxUsd',
} as const

const check = (input: TransactionPresetInput, fxRate?: string) =>
  presetProblem(input, fxRate, accounts)

describe('presetProblem', () => {
  it('accepts each preset as the forms build it', () => {
    for (const input of [expense, income, toMe, settlement]) expect(check(input)).toBeUndefined()
    expect(check({ ...toMe, preset: 'pool-to-her', recipientAccountId: 'daniela' })).toBeUndefined()
    expect(
      check({ ...settlement, fromAccountId: 'daniela', toAccountId: 'carlos' }),
    ).toBeUndefined()
    expect(check(purchase, '1400')).toBeUndefined()
    expect(check(withdrawal, '1400')).toBeUndefined()
  })

  it('accepts a settlement from the pool to either of them', () => {
    for (const toAccountId of ['carlos', 'daniela']) {
      expect(check({ ...settlement, fromAccountId: 'pool', toAccountId })).toBeUndefined()
    }
  })

  it.each([0, -100])('refuses an amount of %i', (amountMinor) => {
    for (const input of [expense, income, toMe, settlement]) {
      expect(check({ ...input, amountMinor })).toBe('Amounts must be greater than zero')
    }
    expect(check({ ...purchase, arsMinor: amountMinor }, '1400')).toBe(
      'Amounts must be greater than zero',
    )
    expect(check({ ...purchase, usdMinor: amountMinor }, '1400')).toBe(
      'Amounts must be greater than zero',
    )
  })

  it.each([0, -140_000])('refuses a withdrawal that used %i pesos', (arsMinor) => {
    expect(check({ ...withdrawal, arsMinor }, '1400')).toBe('Amounts must be greater than zero')
  })

  it.each([140_000, 139_999, 0])('refuses 140000 used out of %i withdrawn', (withdrawnMinor) => {
    expect(check({ ...withdrawal, withdrawnMinor }, '1400')).toBe(
      'The pesos used must be less than the pesos withdrawn',
    )
  })

  it('refuses a rate that does not match the two amounts', () => {
    expect(check(purchase, '1500')).toBe('The FX rate does not match the amounts')
  })

  it.each<[string, TransactionPresetInput]>([
    ['an expense paid from a category', { ...expense, fundingAccountId: 'water' }],
    ['an expense into money', { ...expense, categoryAccountId: 'carlos' }],
    ['income into a category', { ...income, receivingAccountId: 'water' }],
    ['income of only one person', { ...income, incomeAccountId: 'ownRent' }],
    ['income from money', { ...income, incomeAccountId: 'carlos' }],
    ['a transfer not from the pool', { ...toMe, poolAccountId: 'daniela' }],
    ['a transfer to the other person', { ...toMe, recipientAccountId: 'daniela' }],
    ['a settlement into the pool', { ...settlement, toAccountId: 'pool' }],
    ['a settlement with oneself', { ...settlement, toAccountId: 'carlos' }],
    ['dollars paid from own pesos', { ...purchase, poolArsAccountId: 'carlos' }],
    ['dollars to the wrong person', { ...purchase, carlosUsdAccountId: 'danielaUsd' }],
    ['a withdrawal not from the pool', { ...withdrawal, poolArsAccountId: 'daniela' }],
    ['a withdrawal whose rest goes to Carlos', { ...withdrawal, danielaArsAccountId: 'carlos' }],
    ['a withdrawal with dollars for Daniela', { ...withdrawal, carlosUsdAccountId: 'danielaUsd' }],
    ['a withdrawal without its FX account', { ...withdrawal, fxUsdAccountId: 'water' }],
    ['a purchase without its FX account', { ...purchase, fxArsAccountId: 'water' }],
  ])('refuses %s', (_, input) => {
    expect(check(input, '1400')).toBe('The accounts do not match the preset')
  })
})

describe('openingProblem', () => {
  const opening = buildOpening(
    {
      balances: [
        { accountId: 'pool', amountMinor: 1001 },
        { accountId: 'carlos', amountMinor: 300 },
      ],
      iou: { ARS: 50, USD: -20 },
      equityAccountIds: { ARS: 'eqArs', USD: 'eqUsd' },
    },
    accounts,
  )
  const refused = 'The opening is not the one its balances and debt make'

  it('accepts what buildOpening makes, in any order', () => {
    expect(openingProblem(opening, accounts)).toBeUndefined()
    const shuffled = {
      postings: [...opening.postings].reverse(),
      allocations: [...opening.allocations].reverse(),
    }
    expect(openingProblem(shuffled, accounts)).toBeUndefined()
  })

  it('refuses a balanced entry that is not an opening', () => {
    const other = {
      postings: [
        { accountId: 'pool', amountMinor: -100, currency: 'ARS' as const },
        { accountId: 'water', amountMinor: 100, currency: 'ARS' as const },
      ],
      allocations: [
        { currency: 'ARS' as const, person: 'C' as const, shareMinor: 50 },
        { currency: 'ARS' as const, person: 'D' as const, shareMinor: 50 },
      ],
    }
    expect(openingProblem(other, accounts)).toBe(refused)
  })
})
