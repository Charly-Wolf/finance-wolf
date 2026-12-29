import type { ListedTransaction } from '@finance-wolf/shared'
import type { Account } from '../../lib/api'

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
