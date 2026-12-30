import type { BeforeOpening } from './before-opening'
import { addSafe, type IouDeltas, type Person } from './ledger'
import type { Currency } from './money'

/** What a change does to the debt there was. */
export type DebtChange =
  | { readonly type: 'up' | 'down' | 'flipped'; readonly debtor: Person; readonly minor: number }
  | { readonly type: 'settled' }

/**
 * `before` and `delta` follow the IOU sign: positive means Daniela owes Carlos.
 * `minor` is the size of the change, or of the new debt once it changed side.
 */
export function debtChange(before: number, delta: number): DebtChange | undefined {
  if (delta === 0) return undefined
  const after = addSafe(before, delta, 'IOU')
  if (after === 0) return { type: 'settled' }
  const debtor: Person = after > 0 ? 'D' : 'C'
  if (before !== 0 && before > 0 !== after > 0) {
    return { type: 'flipped', debtor, minor: Math.abs(after) }
  }
  const type = Math.abs(after) > Math.abs(before) ? 'up' : 'down'
  return { type, debtor, minor: Math.abs(delta) }
}

type TimelineEntry = {
  readonly id: string
  readonly date: string
  readonly kind: string
  readonly reversedById: string | null
  readonly beforeOpening: BeforeOpening | null
}

const noDebt: IouDeltas = { ARS: 0, USD: 0, EUR: 0 }

/** The entries that move the debt, in the order they move it. `entries` come newest first. */
function countedOldestFirst<T extends TimelineEntry>(entries: readonly T[]): T[] {
  // The opening states where the debt starts, also for entries dated before it.
  const opening = (entry: T) => Number(entry.kind === 'opening')
  return entries
    .filter(
      (entry) =>
        entry.kind !== 'reversal' &&
        entry.reversedById === null &&
        entry.beforeOpening !== 'included',
    )
    .reverse()
    .sort((a, b) => opening(b) - opening(a) || a.date.localeCompare(b.date))
}

/**
 * The debt there was before each entry that counts, and the debt now.
 * `entries` come newest first, as the API lists them.
 */
export function debtTimeline<T extends TimelineEntry>(
  entries: readonly T[],
  deltaOf: (entry: T) => IouDeltas | undefined,
): { before: Map<string, IouDeltas>; total: IouDeltas } {
  const counted = countedOldestFirst(entries)

  const before = new Map<string, IouDeltas>()
  let total = noDebt
  for (const entry of counted) {
    before.set(entry.id, total)
    const delta = deltaOf(entry) ?? noDebt
    total = {
      ARS: addSafe(total.ARS, delta.ARS, 'IOU'),
      USD: addSafe(total.USD, delta.USD, 'IOU'),
      EUR: addSafe(total.EUR, delta.EUR, 'IOU'),
    }
  }
  return { before, total }
}

/**
 * The day the debt of each currency last left zero or changed side; null when it has been there
 * since the opening, or there is none. Never a day before the opening.
 */
export function debtSince<T extends TimelineEntry>(
  entries: readonly T[],
  deltaOf: (entry: T) => IouDeltas | undefined,
  openingDate: string | null,
): Record<Currency, string | null> {
  const since: Record<Currency, string | null> = { ARS: null, USD: null, EUR: null }
  const total: IouDeltas = { ARS: 0, USD: 0, EUR: 0 }
  for (const entry of countedOldestFirst(entries)) {
    const delta = deltaOf(entry) ?? noDebt
    for (const currency of ['ARS', 'USD', 'EUR'] as const) {
      const before = total[currency]
      const after = addSafe(before, delta[currency], 'IOU')
      total[currency] = after
      if (after === 0) since[currency] = null
      else if (Math.sign(after) !== Math.sign(before)) {
        const fromOpening =
          entry.kind === 'opening' || (openingDate !== null && entry.date < openingDate)
        since[currency] = fromOpening ? null : entry.date
      }
    }
  }
  return since
}
