import { describe, expect, it } from 'vitest'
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
