import type { BeforeOpening } from './before-opening'
import { addSafe, type IouDeltas, type Person } from './ledger'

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

/**
 * The debt there was before each entry that counts, and the debt now.
 * `entries` come newest first, as the API lists them.
 */
export function debtTimeline<T extends TimelineEntry>(
  entries: readonly T[],
  deltaOf: (entry: T) => IouDeltas | undefined,
): { before: Map<string, IouDeltas>; total: IouDeltas } {
  // The opening states where the debt starts, also for entries dated before it.
  const opening = (entry: T) => Number(entry.kind === 'opening')
  const counted = entries
    .filter(
      (entry) =>
        entry.kind !== 'reversal' &&
        entry.reversedById === null &&
        entry.beforeOpening !== 'included',
    )
    .reverse()
    .sort((a, b) => opening(b) - opening(a) || a.date.localeCompare(b.date))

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
