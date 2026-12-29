import {
  balancesResponseSchema,
  calculateIouDeltas,
  calculatePersonBalances,
  isPrivateAccount,
  type BalancesResponse,
  type Currency,
  type LedgerAccount,
  type LedgerPosting,
  type LedgerTransaction,
} from '@finance-wolf/shared'
import { Hono } from 'hono'
import type { AuthBindings, AuthVariables } from './auth'

type RouteEnv = {
  Bindings: Env & AuthBindings
  Variables: AuthVariables
}

type AccountBalanceRow = {
  id: string
  code: string
  owner: 'C' | 'D' | 'P'
  currency: Currency
  minor: number
}

type AssetPostingRow = {
  txnId: string
  accountId: string
  currency: Currency
  accountCurrency: Currency
  amountMinor: number
  kind: 'asset' | 'income' | 'expense' | 'fx' | 'equity'
  owner: 'C' | 'D' | 'P' | null
}

type AllocationRow = {
  txnId: string
  currency: Currency
  person: 'C' | 'D'
  shareMinor: number
}

type TransactionState = {
  postings: LedgerPosting[]
  allocations: LedgerTransaction['allocations'][number][]
}

const currencies: Currency[] = ['ARS', 'EUR', 'USD']

function addSafe(current: number, amount: number): number {
  const total = current + amount
  if (!Number.isSafeInteger(total)) throw new Error('Balance exceeds safe integer range')
  return total
}

export const balanceRoutes = new Hono<RouteEnv>()

export async function loadBalances(db: D1Database): Promise<BalancesResponse> {
  const [accountsResult, postingsResult, allocationsResult, reconciliation, liveOpening] =
    await Promise.all([
      db
        .prepare(
          `SELECT a.id, a.code, a.owner, a.currency, COALESCE(balances.minor, 0) AS minor
         FROM account a
         LEFT JOIN (
           SELECT p.account_id, SUM(p.amount_minor) AS minor
           FROM posting p
           JOIN txn t ON t.id = p.txn_id
           WHERE t.finalized = 1
           GROUP BY p.account_id
         ) balances ON balances.account_id = a.id
         WHERE a.kind = 'asset'
         ORDER BY a.code`,
        )
        .all<AccountBalanceRow>(),
      db
        .prepare(
          `SELECT p.txn_id AS txnId, p.account_id AS accountId, p.currency,
                a.currency AS accountCurrency,
                p.amount_minor AS amountMinor, a.kind, a.owner
         FROM posting p
         JOIN txn t ON t.id = p.txn_id
         JOIN account a ON a.id = p.account_id
         WHERE t.finalized = 1`,
        )
        .all<AssetPostingRow>(),
      db
        .prepare(
          `SELECT al.txn_id AS txnId, al.currency, al.person, al.share_minor AS shareMinor
         FROM allocation al
         JOIN txn t ON t.id = al.txn_id
         WHERE t.finalized = 1`,
        )
        .all<AllocationRow>(),
      db.prepare("SELECT value FROM app_meta WHERE key = 'balances_reconciled'").first<{
        value: string
      }>(),
      db
        .prepare(
          `SELECT t.id FROM txn t
         WHERE t.kind = 'opening' AND t.finalized = 1
           AND NOT EXISTS (SELECT 1 FROM txn r WHERE r.reverses_id = t.id)
         LIMIT 1`,
        )
        .first<{ id: string }>(),
    ])

  const ledgerAccounts = new Map<string, LedgerAccount>()
  const transactions = new Map<string, TransactionState>()
  for (const posting of postingsResult.results) {
    if (posting.kind === 'asset') {
      if (posting.owner === null) throw new Error(`Asset account ${posting.accountId} has no owner`)
      ledgerAccounts.set(posting.accountId, {
        id: posting.accountId,
        currency: posting.accountCurrency,
        kind: 'asset',
        owner: posting.owner,
      })
    } else {
      ledgerAccounts.set(posting.accountId, {
        id: posting.accountId,
        currency: posting.accountCurrency,
        kind: posting.kind,
      })
    }

    const transaction = transactions.get(posting.txnId) ?? { postings: [], allocations: [] }
    transaction.postings.push({
      accountId: posting.accountId,
      amountMinor: posting.amountMinor,
      currency: posting.currency,
    })
    transactions.set(posting.txnId, transaction)
  }

  for (const allocation of allocationsResult.results) {
    const transaction = transactions.get(allocation.txnId) ?? { postings: [], allocations: [] }
    transaction.allocations.push({
      currency: allocation.currency,
      person: allocation.person,
      shareMinor: allocation.shareMinor,
    })
    transactions.set(allocation.txnId, transaction)
  }

  const iouByCurrency = new Map<Currency, number>(currencies.map((currency) => [currency, 0]))
  for (const transaction of transactions.values()) {
    const deltas = calculateIouDeltas(transaction, ledgerAccounts)
    for (const currency of currencies) {
      iouByCurrency.set(currency, addSafe(iouByCurrency.get(currency) ?? 0, deltas[currency]))
    }
  }

  const accountBalances = accountsResult.results.map((account) => {
    if (!Number.isSafeInteger(account.minor)) {
      throw new Error('Balance exceeds safe integer range')
    }
    return account
  })
  const poolByCurrency = new Map<Currency, number>(currencies.map((currency) => [currency, 0]))
  for (const account of accountBalances) {
    if (account.owner === 'P') {
      poolByCurrency.set(
        account.currency,
        addSafe(poolByCurrency.get(account.currency) ?? 0, account.minor),
      )
    }
  }

  const iou = currencies.map((currency) => ({
    currency,
    minor: iouByCurrency.get(currency) ?? 0,
  }))

  return balancesResponseSchema.parse({
    provisional: reconciliation?.value !== 'true' && liveOpening === null,
    iou,
    pool: currencies.map((currency) => ({
      currency,
      minor: poolByCurrency.get(currency) ?? 0,
    })),
    accounts: accountBalances,
    people: calculatePersonBalances(accountBalances, iou),
  })
}

balanceRoutes.get('/api/balances', async (c) => {
  const balances = await loadBalances(c.env.DB)
  if (c.get('member').person !== 'D') return c.json(balances)
  // Totals and debt are already computed; only the per-account figures are withheld.
  return c.json({
    ...balances,
    accounts: balances.accounts.map((account) =>
      isPrivateAccount(account.code) ? { ...account, minor: null } : account,
    ),
  })
})
