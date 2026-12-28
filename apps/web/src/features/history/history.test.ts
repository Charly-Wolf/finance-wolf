import { describe, expect, it } from 'vitest'
import type { Account } from '../../lib/api'
import { accounts, entry, transfer } from './fixtures'
import { historyRows } from './history'

describe('history rows', () => {
  it('describes an expense with its funding, split and IOU effect', () => {
    expect(historyRows([entry(1)], accounts)).toEqual([
      {
        id: entry(1).id,
        date: '2026-12-27',
        description: 'Entry 1',
        voided: false,
        isPayment: false,
        isSettlement: false,
        isOpening: false,
        isIncome: false,
        amounts: [{ currency: 'ARS', minor: 10_000 }],
        from: ['C:Galicia:ARS'],
        to: [],
        split: 'shared',
        effects: [{ currency: 'ARS', minor: 5_000 }],
        editable: {
          preset: 'shared',
          amountMinor: 10_000,
          currency: 'ARS',
          date: '2026-12-27',
          description: 'Entry 1',
          fundingAccountId: accounts[1]?.id,
          categoryAccountId: accounts[2]?.id,
        },
      },
    ])
  })

  it('shows both ends of a transfer', () => {
    expect(historyRows([entry(1, transfer)], accounts)[0]).toMatchObject({
      amounts: [{ currency: 'ARS', minor: 700 }],
      from: ['P:BancoNacion:ARS'],
      to: ['C:Galicia:ARS'],
      split: undefined,
      effects: [{ currency: 'ARS', minor: -350 }],
    })
  })

  it.each([
    [10_000, 0, 'carlos'],
    [0, 10_000, 'daniela'],
    [7_000, 3_000, undefined],
  ] as const)('names the split C %i / D %i', (c, d, split) => {
    const allocations = [
      { currency: 'ARS', person: 'C', shareMinor: c },
      { currency: 'ARS', person: 'D', shareMinor: d },
    ] as const
    expect(historyRows([entry(1, { allocations: [...allocations] })], accounts)[0]?.split).toBe(
      split,
    )
  })

  it('lists no reversals and marks what was voided or paid', () => {
    const rows = historyRows(
      [
        entry(1, { kind: 'reversal', reversesId: entry(2).id }),
        entry(2, { reversedById: entry(1).id }),
        entry(3, { instanceId: entry(9).id }),
      ],
      accounts,
    )
    expect(rows.map((row) => [row.id, row.voided, row.isPayment])).toEqual([
      [entry(2).id, true, false],
      [entry(3).id, false, true],
    ])
  })
})

describe('shared income', () => {
  it('is tagged, shows where it landed and can be edited', () => {
    const income: Account = {
      id: '00000000-0000-4000-8000-000000000009',
      code: 'P:Pension',
      kind: 'income',
      owner: null,
      currency: 'ARS',
      archived: false,
    }
    const row = historyRows(
      [
        entry(1, {
          kind: 'income',
          postings: [
            { accountId: accounts[0]!.id, amountMinor: 100, currency: 'ARS' },
            { accountId: income.id, amountMinor: -100, currency: 'ARS' },
          ],
          allocations: [
            { currency: 'ARS', person: 'C', shareMinor: -50 },
            { currency: 'ARS', person: 'D', shareMinor: -50 },
          ],
        }),
      ],
      [...accounts, income],
    )[0]

    expect(row).toMatchObject({
      isIncome: true,
      from: [],
      to: ['P:BancoNacion:ARS'],
      split: 'shared',
      effects: [],
      editable: {
        preset: 'shared-income',
        amountMinor: 100,
        currency: 'ARS',
        receivingAccountId: accounts[0]!.id,
        incomeAccountId: income.id,
      },
    })
  })

  it('can only be voided when the form does not offer its concept', () => {
    const other: Account = {
      id: '00000000-0000-4000-8000-000000000008',
      code: 'C:Rent-Apartment',
      kind: 'income',
      owner: null,
      currency: 'ARS',
      archived: false,
    }
    const transaction = entry(1, {
      kind: 'income',
      postings: [
        { accountId: accounts[0]!.id, amountMinor: 100, currency: 'ARS' },
        { accountId: other.id, amountMinor: -100, currency: 'ARS' },
      ],
      allocations: [
        { currency: 'ARS', person: 'C', shareMinor: -50 },
        { currency: 'ARS', person: 'D', shareMinor: -50 },
      ],
    })

    expect(historyRows([transaction], [...accounts, other])[0]?.editable).toBeUndefined()
  })
})
