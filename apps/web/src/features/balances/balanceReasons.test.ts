import {
  buildPreset,
  type ListedTransaction,
  type TransactionPresetInput,
} from '@finance-wolf/shared'
import { describe, expect, it } from 'vitest'
import type { Account } from '../../lib/api'
import { balanceReasons } from './balanceReasons'

const id = (value: number) => `00000000-0000-4000-8000-${String(value).padStart(12, '0')}`

function asset(number: number, code: string, owner: 'C' | 'D' | 'P'): Account {
  const currency = code.split(':')[2] as Account['currency']
  return { id: id(number), code, kind: 'asset', owner, currency, archived: false }
}

function category(
  number: number,
  code: string,
  kind: Account['kind'],
  currency: Account['currency'] = 'ARS',
): Account {
  return { id: id(number), code, kind, owner: null, currency, archived: false }
}

const accounts: Account[] = [
  asset(1, 'P:BancoNacion:ARS', 'P'),
  asset(2, 'C:Galicia:ARS', 'C'),
  asset(3, 'D:Unreconciled:ARS', 'D'),
  asset(4, 'C:BancoNacion:USD', 'C'),
  asset(5, 'C:Wallet:EUR', 'C'),
  category(11, 'P:Sierra:ARBA', 'expense'),
  category(12, 'P:Trip:EUR', 'expense', 'EUR'),
  category(13, 'FX:ARS', 'fx'),
  category(14, 'FX:USD', 'fx', 'USD'),
]

function entry(
  number: number,
  input: TransactionPresetInput,
  overrides: Partial<ListedTransaction> = {},
): ListedTransaction {
  const { postings, allocations } = buildPreset(input)
  return {
    id: id(100 + number),
    date: '2026-12-20',
    kind: 'expense',
    description: `Entry ${number}`,
    fxRate: null,
    fxSource: null,
    instanceId: null,
    reversesId: null,
    reversedById: null,
    beforeOpening: null,
    finalized: true,
    createdBy: 'carlos@example.test',
    createdAt: '2026-12-20T12:00:00.000Z',
    postings: [...postings],
    allocations: [...allocations],
    ...overrides,
  }
}

const hers = (number: number, amountMinor: number, overrides?: Partial<ListedTransaction>) =>
  entry(
    number,
    {
      preset: 'hers',
      amountMinor,
      currency: 'ARS',
      fundingAccountId: id(2),
      categoryAccountId: id(11),
    },
    overrides,
  )

const settlement = (number: number, amountMinor: number) =>
  entry(
    number,
    {
      preset: 'settlement',
      amountMinor,
      currency: 'ARS',
      fromAccountId: id(3),
      toAccountId: id(2),
    },
    { kind: 'settlement' },
  )

const owes = (ars: number, eur = 0) => [
  { currency: 'ARS' as const, minor: ars },
  { currency: 'EUR' as const, minor: eur },
  { currency: 'USD' as const, minor: 0 },
]

describe('balanceReasons', () => {
  it('lists what changed the debt with its sign and accounts', () => {
    expect(balanceReasons(owes(10_001), [hers(1, 10_001)], accounts)).toEqual([
      {
        currency: 'ARS',
        totalMinor: 10_001,
        earlierMinor: 0,
        opening: null,
        rows: [
          {
            id: id(101),
            date: '2026-12-20',
            description: 'Entry 1',
            icon: 'briefcase',
            from: ['C:Galicia:ARS'],
            to: [],
            minor: 10_001,
          },
        ],
      },
    ])
  })

  it('leaves out what the opening already had, and keeps what it was missing', () => {
    const [block] = balanceReasons(
      owes(300),
      [hers(1, 500, { beforeOpening: 'included' }), hers(2, 300, { beforeOpening: 'forgotten' })],
      accounts,
    )

    expect(block?.rows.map((row) => row.id)).toEqual([id(102)])
    expect(block?.earlierMinor).toBe(0)
  })

  it('leaves out entries that do not change the debt', () => {
    const shared = entry(2, {
      preset: 'shared',
      amountMinor: 10_000,
      currency: 'ARS',
      fundingAccountId: id(1),
      categoryAccountId: id(11),
    })

    const [block] = balanceReasons(owes(500), [shared, hers(1, 500)], accounts)

    expect(block?.rows.map((row) => row.id)).toEqual([id(101)])
    expect(block?.earlierMinor).toBe(0)
  })

  it('shows money from the pool to Carlos and settlements as they move the debt', () => {
    const fromPool = entry(
      1,
      {
        preset: 'pool-to-me',
        amountMinor: 1_000,
        currency: 'ARS',
        poolAccountId: id(1),
        recipientAccountId: id(2),
      },
      { kind: 'transfer' },
    )

    const [block] = balanceReasons(owes(-1_200), [settlement(2, 700), fromPool], accounts)

    expect(block?.rows.map(({ icon, minor }) => ({ icon, minor }))).toEqual([
      { icon: 'swap', minor: -700 },
      { icon: 'briefcase', minor: -500 },
    ])
  })

  it('hides a voided entry and its reversal', () => {
    const original = hers(1, 900, { reversedById: id(102) })
    const reversal = hers(2, 900, {
      kind: 'reversal',
      reversesId: id(101),
      postings: original.postings.map((p) => ({ ...p, amountMinor: -p.amountMinor })),
      allocations: original.allocations.map((a) => ({ ...a, shareMinor: -a.shareMinor })),
    })

    const [block] = balanceReasons(owes(300), [hers(3, 300), reversal, original], accounts)

    expect(block?.rows.map((row) => row.id)).toEqual([id(103)])
    expect(block?.earlierMinor).toBe(0)
  })

  it('shows the five newest and carries the rest', () => {
    // Listed newest first, as the API answers.
    const listed = [7, 6, 5, 4, 3, 2, 1].map((n) => hers(n, n * 100))

    const [block] = balanceReasons(owes(2_800), listed, accounts)

    expect(block?.rows.map((row) => row.minor)).toEqual([700, 600, 500, 400, 300])
    expect(block?.earlierMinor).toBe(300)
  })

  it('gives the initial debt its own row, however many movements there are', () => {
    const opening = hers(1, 1_000, { kind: 'opening', description: 'Saldo inicial' })
    const listed = [...[7, 6, 5, 4, 3, 2].map((n) => hers(n, 100)), opening]

    const [block] = balanceReasons(owes(1_600), listed, accounts)

    expect(block?.rows).toHaveLength(5)
    expect(block?.rows.every((row) => row.minor === 100)).toBe(true)
    expect(block?.opening).toMatchObject({ id: id(101), minor: 1_000, from: [], to: [] })
    expect(block?.earlierMinor).toBe(100)
  })

  it('has no initial debt when the opening was corrected or left none', () => {
    const voided = hers(1, 1_000, { kind: 'opening', reversedById: id(109) })

    const [block] = balanceReasons(owes(100), [hers(2, 100), voided], accounts)

    expect(block?.opening).toBeNull()
    expect(block?.earlierMinor).toBe(0)
  })

  it('omits the carried amount when the older entries cancel out', () => {
    const listed = [...[7, 6, 5, 4, 3].map((n) => hers(n, 100)), hers(2, 100), settlement(1, 100)]

    const [block] = balanceReasons(owes(500), listed, accounts)

    expect(block?.rows).toHaveLength(5)
    expect(block?.earlierMinor).toBe(0)
  })

  it('explains each currency with a debt on its own, pesos first', () => {
    const euros = [1, 2].map((n) =>
      entry(n, {
        preset: 'hers',
        amountMinor: 50,
        currency: 'EUR',
        fundingAccountId: id(5),
        categoryAccountId: id(12),
      }),
    )
    const pesos = [8, 7, 6, 5, 4].map((n) => hers(n, 100))

    const blocks = balanceReasons(owes(500, 100), [...euros, ...pesos], accounts)

    expect(blocks.map((b) => [b.currency, b.rows.length, b.totalMinor])).toEqual([
      ['ARS', 5, 500],
      ['EUR', 2, 100],
    ])
  })

  it('has nothing to explain when every debt is zero', () => {
    expect(balanceReasons(owes(0), [hers(1, 100)], accounts)).toEqual([])
  })

  it('counts only the pesos of a dollar purchase', () => {
    const purchase = entry(
      1,
      {
        preset: 'usd-carlos',
        arsMinor: 1_000,
        usdMinor: 1,
        poolArsAccountId: id(1),
        carlosUsdAccountId: id(4),
        fxArsAccountId: id(13),
        fxUsdAccountId: id(14),
      },
      { kind: 'fx' },
    )

    const blocks = balanceReasons(owes(-500), [purchase], accounts)

    expect(blocks).toHaveLength(1)
    expect(blocks[0]?.rows).toMatchObject([
      { icon: 'repeat', minor: -500, from: ['P:BancoNacion:ARS'], to: ['C:BancoNacion:USD'] },
    ])
  })
})
