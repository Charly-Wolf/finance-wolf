import { describe, expect, it } from 'vitest'
import {
  buildOpening,
  calculateIouDeltas,
  reverseTransaction,
  validateTransaction,
  type LedgerAccount,
} from './ledger'
import { isPrivateAccount, redactOpening } from './privacy'

const accounts = new Map<string, LedgerAccount>(
  [
    { id: 'galicia', kind: 'asset' as const, owner: 'C' as const, currency: 'ARS' as const },
    { id: 'pool', kind: 'asset' as const, owner: 'P' as const, currency: 'ARS' as const },
    { id: 'mp-usd', kind: 'asset' as const, owner: 'C' as const, currency: 'USD' as const },
    { id: 'equity-ars', kind: 'equity' as const, currency: 'ARS' as const },
    { id: 'equity-usd', kind: 'equity' as const, currency: 'USD' as const },
  ].map((account) => [account.id, account]),
)
const hidden = new Set(['galicia', 'mp-usd'])

const opening = buildOpening(
  {
    balances: [
      { accountId: 'galicia', amountMinor: 1_001 },
      { accountId: 'pool', amountMinor: 501 },
      { accountId: 'mp-usd', amountMinor: 77 },
    ],
    iou: { ARS: 301, USD: -21 },
    equityAccountIds: { ARS: 'equity-ars', USD: 'equity-usd' },
  },
  accounts,
)

describe('isPrivateAccount', () => {
  it.each(['C:Galicia:ARS', 'C:Galicia:USD', 'C:MercadoPago:ARS', 'C:MercadoPago:USD'])(
    'hides %s',
    (code) => expect(isPrivateAccount(code)).toBe(true),
  )

  it.each(['C:BancoNacion:USD:Carlos', 'C:Unreconciled:ARS', 'P:BancoNacion:ARS'])(
    'does not hide %s',
    (code) => expect(isPrivateAccount(code)).toBe(false),
  )
})

describe('redactOpening', () => {
  it.each([
    ['opening', opening],
    ['reversal', reverseTransaction(opening)],
  ])('keeps the %s balanced, with the same effect on the debt', (_, original) => {
    const redacted = redactOpening(original, hidden, accounts)

    expect(() => validateTransaction(redacted, accounts)).not.toThrow()
    expect(calculateIouDeltas(redacted, accounts)).toEqual(calculateIouDeltas(original, accounts))
    expect(redacted.postings.some(({ accountId }) => hidden.has(accountId))).toBe(false)
    expect(redacted.allocations.filter(({ person }) => person === 'D')).toEqual(
      original.allocations.filter(({ person }) => person === 'D'),
    )
  })

  it('leaves no figure from which the hidden amounts can be told', () => {
    const redacted = redactOpening(opening, hidden, accounts)
    const without = buildOpening(
      {
        balances: [{ accountId: 'pool', amountMinor: 501 }],
        iou: { ARS: 301, USD: -21 },
        equityAccountIds: { ARS: 'equity-ars', USD: 'equity-usd' },
      },
      accounts,
    )

    expect(redacted).toEqual(without)
  })

  it('does not change an entry that has no opening equity', () => {
    const transfer = {
      postings: [
        { accountId: 'pool', amountMinor: -10, currency: 'ARS' as const },
        { accountId: 'galicia', amountMinor: 10, currency: 'ARS' as const },
      ],
      allocations: [],
    }

    expect(redactOpening(transfer, hidden, accounts)).toEqual(transfer)
  })
})
