import { describe, expect, it } from 'vitest'
import {
  buildOpening,
  buildPreset,
  calculateIouDeltas,
  reverseTransaction,
  type LedgerAccount,
  type LedgerTransaction,
} from './ledger'
import { addToOpening, currentOpeningFigures } from './opening-figures'
import { redactOpening } from './privacy'

const accounts = new Map<string, LedgerAccount>(
  [
    { id: 'galicia', kind: 'asset' as const, owner: 'C' as const, currency: 'ARS' as const },
    { id: 'pool', kind: 'asset' as const, owner: 'P' as const, currency: 'ARS' as const },
    { id: 'mp-usd', kind: 'asset' as const, owner: 'C' as const, currency: 'USD' as const },
    { id: 'tax', kind: 'expense' as const, currency: 'ARS' as const },
    { id: 'equity-ars', kind: 'equity' as const, currency: 'ARS' as const },
    { id: 'equity-usd', kind: 'equity' as const, currency: 'USD' as const },
  ].map((account) => [account.id, account]),
)
const equityAccountIds = { ARS: 'equity-ars', USD: 'equity-usd' }

const opening = buildOpening(
  {
    balances: [
      { accountId: 'galicia', amountMinor: 1_001 },
      { accountId: 'pool', amountMinor: 501 },
    ],
    iou: { ARS: 301, USD: -21 },
    equityAccountIds,
  },
  accounts,
)
const expense = buildPreset({
  preset: 'shared',
  amountMinor: 101,
  currency: 'ARS',
  fundingAccountId: 'galicia',
  categoryAccountId: 'tax',
})

function listed(
  id: string,
  transaction: LedgerTransaction,
  over: Partial<{
    kind: string
    date: string
    reversedById: string | null
    beforeOpening: 'included' | 'forgotten' | null
  }> = {},
) {
  return {
    id,
    date: '2026-06-30',
    kind: 'expense',
    reversedById: null,
    beforeOpening: null,
    ...transaction,
    ...over,
  }
}
const live = listed('live', opening, { kind: 'opening' })

describe('currentOpeningFigures', () => {
  it('is undefined without a live opening', () => {
    const voided = listed('old', opening, { kind: 'opening', reversedById: 'void' })

    expect(currentOpeningFigures([voided], accounts)).toBeUndefined()
  })

  it('states what the live opening declared', () => {
    expect(currentOpeningFigures([live], accounts)).toEqual({
      id: 'live',
      date: '2026-06-30',
      balances: [
        { accountId: 'galicia', amountMinor: 1_001 },
        { accountId: 'pool', amountMinor: 501 },
      ],
      iou: { ARS: 301, USD: -21 },
    })
  })

  it('adds the forgotten entries, odd centavo included, and no other entry', () => {
    const figures = currentOpeningFigures(
      [
        live,
        listed('forgotten', expense, { beforeOpening: 'forgotten' }),
        listed('included', expense, { beforeOpening: 'included' }),
        listed('later', expense, { date: '2026-07-02' }),
      ],
      accounts,
    )

    expect(figures?.balances).toContainEqual({ accountId: 'galicia', amountMinor: 900 })
    // Carlos paid 101 of a half-each bill: her half is 50.
    expect(figures?.iou).toEqual({ ARS: 351, USD: -21 })
  })

  it('leaves no trace of a forgotten entry that was voided', () => {
    const figures = currentOpeningFigures(
      [
        live,
        listed('forgotten', expense, { beforeOpening: 'forgotten', reversedById: 'void' }),
        listed('void', reverseTransaction(expense), {
          kind: 'reversal',
          beforeOpening: 'forgotten',
        }),
      ],
      accounts,
    )

    expect(figures).toEqual(currentOpeningFigures([live], accounts))
  })

  it('shows a balance the forgotten entries left below zero', () => {
    const spent = buildPreset({
      preset: 'mine',
      amountMinor: 2_000,
      currency: 'ARS',
      fundingAccountId: 'galicia',
      categoryAccountId: 'tax',
    })
    const figures = currentOpeningFigures(
      [live, listed('forgotten', spent, { beforeOpening: 'forgotten' })],
      accounts,
    )

    expect(figures?.balances).toContainEqual({ accountId: 'galicia', amountMinor: -999 })
  })
})

describe('addToOpening', () => {
  it('restores the balances redactOpening removed', () => {
    const full = buildOpening(
      {
        balances: [
          { accountId: 'galicia', amountMinor: 1_001 },
          { accountId: 'pool', amountMinor: 501 },
          { accountId: 'mp-usd', amountMinor: 77 },
        ],
        iou: { ARS: 301 },
        equityAccountIds,
      },
      accounts,
    )
    const redacted = redactOpening(full, new Set(['galicia', 'mp-usd']), accounts)

    const restored = addToOpening(
      redacted,
      [
        { accountId: 'galicia', amountMinor: 1_001 },
        // A currency with nothing left in the redacted entry gets its equity and shares back.
        { accountId: 'mp-usd', amountMinor: 77 },
      ],
      accounts,
      equityAccountIds,
    )

    expect(calculateIouDeltas(restored, accounts)).toEqual(calculateIouDeltas(full, accounts))
    expect(currentOpeningFigures([listed('x', restored, { kind: 'opening' })], accounts)).toEqual(
      currentOpeningFigures([listed('x', full, { kind: 'opening' })], accounts),
    )
  })

  it('refuses a balance below zero', () => {
    expect(() =>
      addToOpening(opening, [{ accountId: 'mp-usd', amountMinor: -1 }], accounts, equityAccountIds),
    ).toThrow('negative')
  })
})
