/**
 * How an entry dated on or before the opening relates to it (design D24): the declared balances
 * already had it, or it was missing from them.
 */
export type BeforeOpening = 'included' | 'forgotten'

/**
 * What an entry is today, from what was answered when it was written. A forgotten entry was
 * missing from one opening only: a corrected opening states the real balances, so it has it.
 * Null is an ordinary entry. Everything but `included` counts in balances and debt.
 */
export function beforeOpeningNow(
  entry: { readonly beforeOpening: BeforeOpening | null; readonly openingId: string | null },
  liveOpeningId: string | null,
): BeforeOpening | null {
  if (entry.beforeOpening !== 'forgotten') return entry.beforeOpening
  return liveOpeningId !== null && entry.openingId === liveOpeningId ? 'forgotten' : 'included'
}
