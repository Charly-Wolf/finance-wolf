import type { LedgerAccount, LedgerTransaction } from './ledger'

/** Carlos's everyday accounts: Daniela never gets their balances (design D23). */
export function isPrivateAccount(code: string): boolean {
  return /^C:(Galicia|MercadoPago):/.test(code)
}

/**
 * The entry without the balances it declares for `hiddenIds`, which must be Carlos's own accounts.
 * Each removed amount moves into the currency's opening equity and into Carlos's share, so the
 * result still balances, has the same effect on the debt and says nothing about what was removed.
 * Entries without opening equity are returned as they are: what moved through an account is not its
 * balance.
 */
export function redactOpening(
  transaction: LedgerTransaction,
  hiddenIds: ReadonlySet<string>,
  accounts: ReadonlyMap<string, LedgerAccount>,
): LedgerTransaction {
  const postings = transaction.postings.map((posting) => ({ ...posting }))
  const allocations = transaction.allocations.map((allocation) => ({ ...allocation }))
  const removed = new Set<number>()

  postings.forEach((posting, index) => {
    if (!hiddenIds.has(posting.accountId)) return
    const equity = postings.find(
      (other) =>
        other.currency === posting.currency && accounts.get(other.accountId)?.kind === 'equity',
    )
    const carlos = allocations.find(
      (allocation) => allocation.currency === posting.currency && allocation.person === 'C',
    )
    if (!equity || !carlos) return
    equity.amountMinor += posting.amountMinor
    carlos.shareMinor += posting.amountMinor
    removed.add(index)
  })

  return { postings: postings.filter((_, index) => !removed.has(index)), allocations }
}
