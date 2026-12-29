import {
  isPrivateAccount,
  redactOpening,
  type LedgerAccount,
  type LedgerTransaction,
  type Person,
} from '@finance-wolf/shared'

/**
 * The entries as `viewer` may receive them. Only for responses: writes, reversals included, must
 * keep reading the full entry.
 */
export async function visibleTransactions<T extends LedgerTransaction>(
  db: D1Database,
  viewer: Person,
  transactions: readonly T[],
): Promise<T[]> {
  if (viewer !== 'D') return [...transactions]

  const result = await db
    .prepare("SELECT id, code, kind, currency FROM account WHERE kind IN ('asset', 'equity')")
    .all<{ id: string; code: string; kind: 'asset' | 'equity'; currency: 'ARS' | 'USD' | 'EUR' }>()
  const hidden = new Set<string>()
  const accounts = new Map<string, LedgerAccount>()
  for (const { id, code, kind, currency } of result.results) {
    if (kind === 'equity') accounts.set(id, { id, kind, currency })
    else if (isPrivateAccount(code)) hidden.add(id)
  }

  return transactions.map((transaction) => ({
    ...transaction,
    ...redactOpening(transaction, hidden, accounts),
  }))
}
