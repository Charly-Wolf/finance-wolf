import { shiftDay } from './dates'
import { buildPreset } from './ledger'
import type { ListedTransaction, PresetTransactionRequest } from './transaction-schemas'

/** How far apart two entries of the same thing may be dated. */
export const DUPLICATE_DAYS = 3

/** The days in which a duplicate of an entry dated `date` may be. */
export function duplicateRange(date: string): { from: string; to: string } {
  return { from: shiftDay(date, -DUPLICATE_DAYS), to: shiftDay(date, DUPLICATE_DAYS) }
}

type NewKind = 'expense' | 'income' | 'transfer' | 'fx'

/** Settlements are not asked about. */
function kindOf({ preset }: PresetTransactionRequest): NewKind | undefined {
  switch (preset) {
    case 'mine':
    case 'hers':
    case 'shared':
      return 'expense'
    case 'shared-income':
      return 'income'
    case 'pool-to-me':
    case 'pool-to-her':
      return 'transfer'
    case 'settlement':
      return undefined
    default:
      return 'fx'
  }
}

/**
 * The amounts and accounts that make two entries the same: where an income went, both ends of a
 * transfer, and otherwise what left, which for a purchase is the pesos and the dollars. What the
 * money was for and whose it is are left out.
 */
function moved(kind: NewKind, postings: ListedTransaction['postings']): string {
  return postings
    .filter(({ amountMinor }) =>
      kind === 'transfer' ? true : kind === 'income' ? amountMinor > 0 : amountMinor < 0,
    )
    .map(({ accountId, amountMinor, currency }) => `${accountId} ${currency} ${amountMinor}`)
    .sort()
    .join()
}

function daysApart(from: string, to: string): number {
  const [first, last] = from < to ? [from, to] : [to, from]
  let days = 0
  while (shiftDay(first, days) < last) days += 1
  return days
}

/**
 * The stored entry that a new one looks like, the closest in date, or undefined.
 * `ignoreId` is the ID an earlier try of this same save was sent with.
 */
export function findDuplicate(
  request: PresetTransactionRequest,
  entries: readonly ListedTransaction[],
  ignoreId?: string,
): ListedTransaction | undefined {
  const kind = kindOf(request)
  if (!kind) return undefined
  const key = moved(kind, [...buildPreset(request).postings])
  const { from, to } = duplicateRange(request.date)
  return entries
    .filter(
      (entry) =>
        entry.kind === kind &&
        entry.reversedById === null &&
        entry.id !== ignoreId &&
        entry.date >= from &&
        entry.date <= to &&
        moved(kind, entry.postings) === key,
    )
    .sort((a, b) => daysApart(a.date, request.date) - daysApart(b.date, request.date))[0]
}
