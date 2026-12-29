import {
  addToOpening,
  currentOpeningFigures,
  isPrivateAccount,
  redactOpening,
  type LedgerAccount,
  type LedgerTransaction,
  type Person,
} from '@finance-wolf/shared'

/**
 * The corrected opening Daniela sent, with the balances of the accounts she cannot see as they are
 * today. `entries` are the stored ones, in full. Refused when she states one of those accounts, or
 * when one is below zero, which only Carlos can put right.
 */
export async function keepHiddenBalances(
  db: D1Database,
  entries: Parameters<typeof currentOpeningFigures>[0],
  correction: LedgerTransaction,
  accounts: ReadonlyMap<string, LedgerAccount>,
): Promise<LedgerTransaction | 'states_hidden' | 'hidden_below_zero'> {
  const result = await db
    .prepare('SELECT id, code, currency FROM account')
    .all<{ id: string; code: string; currency: 'ARS' | 'USD' | 'EUR' }>()
  const hidden = new Set<string>()
  const equityAccountIds: Partial<Record<'ARS' | 'USD' | 'EUR', string>> = {}
  for (const { id, code, currency } of result.results) {
    if (isPrivateAccount(code)) hidden.add(id)
    if (code === `Equity:Opening:${currency}`) equityAccountIds[currency] = id
  }
  if (correction.postings.some(({ accountId }) => hidden.has(accountId))) return 'states_hidden'

  const kept = (currentOpeningFigures(entries, accounts)?.balances ?? []).filter(({ accountId }) =>
    hidden.has(accountId),
  )
  if (kept.some(({ amountMinor }) => amountMinor < 0)) return 'hidden_below_zero'
  return addToOpening(correction, kept, accounts, equityAccountIds)
}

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
