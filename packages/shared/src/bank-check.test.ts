import { describe, expect, it } from 'vitest'
import {
  bankCheckPart,
  bankDifference,
  createBankCheckSchema,
  differencePreset,
  isBankCheckAccount,
  isOldBankCheck,
} from './bank-check'
import { buildPreset, calculateIouDeltas, reverseTransaction, type LedgerAccount } from './ledger'

const pool = { code: 'P:BancoNacion:ARS', owner: 'P' as const }
const carlos = { code: 'C:BancoNacion:USD:Carlos', owner: 'C' as const }
const galicia = { code: 'C:Galicia:ARS', owner: 'C' as const }
const daniela = { code: 'D:BancoNacion:USD:Daniela', owner: 'D' as const }

describe('isBankCheckAccount', () => {
  const mercadoPago = { code: 'C:MercadoPago:USD', owner: 'C' as const }

  it.each([
    [pool, true, true],
    [carlos, true, true],
    [daniela, true, true],
    [galicia, true, false],
    [mercadoPago, true, false],
    [{ code: 'P:BancoNacion:USD:Shared', owner: 'P' as const }, false, false],
    [{ code: 'C:Unreconciled:ARS', owner: 'C' as const }, false, false],
    [{ code: 'D:Unreconciled:ARS', owner: 'D' as const }, false, false],
    [{ code: 'P:Pension', owner: null }, false, false],
  ])('%o can be checked by Carlos: %s, by Daniela: %s', (account, byCarlos, byDaniela) => {
    expect(isBankCheckAccount(account, 'C')).toBe(byCarlos)
    expect(isBankCheckAccount(account, 'D')).toBe(byDaniela)
  })
})

describe('bankCheckPart', () => {
  it.each([
    [pool, 'P'],
    [carlos, 'C'],
    [daniela, 'D'],
    [galicia, null],
    [{ code: 'P:BancoNacion:USD:Shared', owner: 'P' as const }, null],
  ])('%o is the common money of %s', (account, part) => {
    expect(bankCheckPart(account)).toBe(part)
  })
})

describe('isOldBankCheck', () => {
  it('is old once more than the chosen days went by', () => {
    expect(isOldBankCheck(0, 14)).toBe(false)
    expect(isOldBankCheck(14, 14)).toBe(false)
    expect(isOldBankCheck(15, 14)).toBe(true)
    expect(isOldBankCheck(8, 7)).toBe(true)
    expect(isOldBankCheck(30, 60)).toBe(false)
  })

  it('is never old when that was chosen', () => {
    expect(isOldBankCheck(400, null)).toBe(false)
  })
})

describe('bankDifference', () => {
  it('is what the bank has over the app', () => {
    expect(bankDifference({ bankMinor: 78_000, appMinor: 80_000 })).toBe(-2_000)
    expect(bankDifference({ bankMinor: 0, appMinor: -5 })).toBe(5)
  })
})

describe('differencePreset', () => {
  const accounts = new Map<string, LedgerAccount>([
    ['galicia', { id: 'galicia', kind: 'asset', owner: 'C', currency: 'ARS' }],
    ['pool', { id: 'pool', kind: 'asset', owner: 'P', currency: 'ARS' }],
    ['carlos', { id: 'carlos', kind: 'asset', owner: 'C', currency: 'USD' }],
    ['daniela', { id: 'daniela', kind: 'asset', owner: 'D', currency: 'USD' }],
    ['fees-ARS', { id: 'fees-ARS', kind: 'expense', currency: 'ARS' }],
    ['fees-USD', { id: 'fees-USD', kind: 'expense', currency: 'USD' }],
    ['interest', { id: 'interest', kind: 'income', currency: 'ARS' }],
  ])

  it.each([
    ['more pesos', pool, 'pool', 'ARS' as const, 1_001, 'shared-income'],
    ['fewer pesos', pool, 'pool', 'ARS' as const, -1_001, 'shared'],
    ['one centavo less', pool, 'pool', 'ARS' as const, -1, 'shared'],
    ['fewer dollars of Carlos', carlos, 'carlos', 'USD' as const, -2_001, 'mine'],
    ['fewer pesos in Galicia', galicia, 'galicia', 'ARS' as const, -2_001, 'mine'],
    ['fewer dollars of Daniela', daniela, 'daniela', 'USD' as const, -2_001, 'hers'],
  ])('records %s without changing the debt', (_, account, id, currency, difference, expected) => {
    const preset = differencePreset(account, difference)
    expect(preset).toBe(expected)
    if (!preset) return

    const amountMinor = Math.abs(difference)
    const entry = buildPreset(
      preset === 'shared-income'
        ? { preset, amountMinor, currency, receivingAccountId: id, incomeAccountId: 'interest' }
        : {
            preset,
            amountMinor,
            currency,
            fundingAccountId: id,
            categoryAccountId: `fees-${currency}`,
          },
    )
    // The account moves by exactly the difference, and nobody owes more or less.
    expect(entry.postings.find((posting) => posting.accountId === id)?.amountMinor).toBe(difference)
    for (const transaction of [entry, reverseTransaction(entry)]) {
      const deltas = calculateIouDeltas(transaction, accounts)
      expect(Object.values(deltas).every((delta) => delta === 0)).toBe(true)
    }
  })

  it.each([
    ['nothing differs', pool, 0],
    ['Carlos has more dollars', carlos, 500],
    ['Daniela has more dollars', daniela, 500],
    ['Galicia has more', galicia, 500],
  ])('offers nothing when %s', (_, account, difference) => {
    expect(differencePreset(account, difference)).toBeUndefined()
  })
})

describe('createBankCheckSchema', () => {
  const request = {
    id: '00000000-0000-4000-8000-000000000001',
    accountId: '00000000-0000-4000-8000-000000000002',
    bankMinor: 0,
  }

  it('accepts an empty account', () => {
    expect(createBankCheckSchema.safeParse(request).success).toBe(true)
  })

  it.each([{ bankMinor: -1 }, { bankMinor: 1.5 }, { appMinor: 1 }, { accountId: 'x' }])(
    'refuses %o',
    (change) => {
      expect(createBankCheckSchema.safeParse({ ...request, ...change }).success).toBe(false)
    },
  )
})
