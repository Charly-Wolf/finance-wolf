import {
  debtTimeline,
  matchesMovement,
  countByMonth,
  movementsQuerySchema,
  pageMovements,
  type ListedMovement,
  type ListedTransaction,
  type MovementPage,
} from '@finance-wolf/shared'
import type { Account } from '../../lib/api'
import { transactionIouDeltas } from '../../lib/iouEffect'

const id = (value: number) => `00000000-0000-4000-8000-${String(value).padStart(12, '0')}`

export const accounts: Account[] = [
  {
    id: id(1),
    code: 'P:BancoNacion:ARS',
    kind: 'asset',
    owner: 'P',
    currency: 'ARS',
    archived: false,
  },
  { id: id(2), code: 'C:Galicia:ARS', kind: 'asset', owner: 'C', currency: 'ARS', archived: true },
  {
    id: id(3),
    code: 'P:Sierra:ARBA',
    kind: 'expense',
    owner: null,
    currency: 'ARS',
    archived: false,
  },
]

export function entry(
  number: number,
  overrides: Partial<ListedTransaction> = {},
): ListedTransaction {
  return {
    id: id(100 + number),
    date: '2026-12-27',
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
    createdAt: '2026-12-27T12:00:00.000Z',
    postings: [
      { accountId: id(3), amountMinor: 10_000, currency: 'ARS' },
      { accountId: id(2), amountMinor: -10_000, currency: 'ARS' },
    ],
    allocations: [
      { currency: 'ARS', person: 'C', shareMinor: 5_000 },
      { currency: 'ARS', person: 'D', shareMinor: 5_000 },
    ],
    ...overrides,
  }
}

export const transfer: Partial<ListedTransaction> = {
  kind: 'transfer',
  postings: [
    { accountId: id(1), amountMinor: -700, currency: 'ARS' },
    { accountId: id(2), amountMinor: 700, currency: 'ARS' },
  ],
  allocations: [],
}

/** Dollars for Carlos with half of a withdrawal; the rest is Daniela's. */
export function withdrawalPurchase(number: number, known: Account[]): ListedTransaction {
  const of = (code: string) => known.find((account) => account.code === code)!.id
  return entry(number, {
    kind: 'fx',
    description: 'Dollars',
    fxRate: '1250',
    fxSource: 'Banco Nación',
    postings: [
      { accountId: of('P:BancoNacion:ARS'), amountMinor: -50_000_000, currency: 'ARS' },
      { accountId: of('FX:ARS'), amountMinor: 25_000_000, currency: 'ARS' },
      { accountId: of('D:Unreconciled:ARS'), amountMinor: 25_000_000, currency: 'ARS' },
      { accountId: of('C:BancoNacion:USD:Carlos'), amountMinor: 20_000, currency: 'USD' },
      { accountId: of('FX:USD'), amountMinor: -20_000, currency: 'USD' },
    ],
    allocations: [
      { currency: 'ARS', person: 'C', shareMinor: 25_000_000 },
      { currency: 'ARS', person: 'D', shareMinor: 0 },
      { currency: 'USD', person: 'C', shareMinor: -20_000 },
      { currency: 'USD', person: 'D', shareMinor: 0 },
    ],
  })
}

/** The entries with the debt the API puts beside each. */
export function withDebt(transactions: ListedTransaction[], known: Account[]): ListedMovement[] {
  const deltaOf = (transaction: ListedTransaction) => transactionIouDeltas(transaction, known)
  const { before, total } = debtTimeline(transactions, deltaOf)
  return transactions.map((transaction) => {
    const debtBefore = before.get(transaction.id)
    const delta = debtBefore && deltaOf(transaction)
    return {
      ...transaction,
      debtBefore,
      debtWithout: {
        ARS: total.ARS - (delta?.ARS ?? 0),
        USD: total.USD - (delta?.USD ?? 0),
        EUR: total.EUR - (delta?.EUR ?? 0),
      },
    }
  })
}

/** What `GET /api/movements` answers for these entries, newest first. */
export function movementPage(
  url: string,
  transactions: ListedTransaction[],
  known: Account[],
  limit?: number,
): MovementPage {
  const params = Object.fromEntries(new URL(url, 'http://test').searchParams)
  const { cursor, ...filter } = movementsQuerySchema.parse(params)
  const matches = (item: ListedTransaction) =>
    matchesMovement(item, filter, { categoryIds: [], conceptIds: [] })
  const page = pageMovements(withDebt(transactions, known), matches, cursor, limit)
  const months = transactions.filter((item) => item.kind !== 'reversal')
  return {
    movements: page?.items ?? [],
    nextCursor: page?.nextCursor ?? null,
    counts: countByMonth(transactions.filter(matches)),
    months: [...new Set(months.map((item) => item.date.slice(0, 7)))],
    categories: [{ id: id(20), name: 'Gas', group: 'sierra', groupName: 'Sierra' }],
    concepts: [{ id: id(30), name: 'Alquiler' }],
  }
}
