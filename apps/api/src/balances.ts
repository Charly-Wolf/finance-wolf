import {
  balancesResponseSchema,
  beforeOpeningNow,
  calculateIouDeltas,
  calculatePersonBalances,
  debtSince,
  isPrivateAccount,
  type BalancesResponse,
  type BeforeOpening,
  type Currency,
  type LedgerAccount,
  type LedgerPosting,
  type LedgerTransaction,
} from '@finance-wolf/shared'
import { Hono } from 'hono'
import type { AuthBindings, AuthVariables } from './auth'
import { liveOpeningSql } from './opening'

type RouteEnv = {
  Bindings: Env & AuthBindings
  Variables: AuthVariables
}

type AccountBalanceRow = {
  id: string
  code: string
  owner: 'C' | 'D' | 'P'
  currency: Currency
}

type AssetPostingRow = {
  txnId: string
  beforeOpening: BeforeOpening | null
  openingId: string | null
  date: string
  txnKind: string
  reversedById: string | null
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
  id: string
  date: string
  kind: string
  reversedById: string | null
  beforeOpening: BeforeOpening | null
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
  // One batch is one snapshot: which entries count depends on the opening that is live with them.
  const [accountRows, postingRows, allocationRows, metaRows, openingRows] = await db.batch([
    db.prepare(
      `SELECT a.id, a.code, a.owner, a.currency FROM account a
       WHERE a.kind = 'asset'
       ORDER BY a.code`,
    ),
    db.prepare(
      `SELECT p.txn_id AS txnId, t.before_opening AS beforeOpening,
              t.opening_id AS openingId, t.date, t.kind AS txnKind, r.id AS reversedById,
              p.account_id AS accountId, p.currency,
              a.currency AS accountCurrency,
              p.amount_minor AS amountMinor, a.kind, a.owner
       FROM posting p
       JOIN txn t ON t.id = p.txn_id
       JOIN account a ON a.id = p.account_id
       LEFT JOIN txn r ON r.reverses_id = t.id AND r.finalized = 1
       WHERE t.finalized = 1
       ORDER BY t.date DESC, t.created_at DESC, t.id DESC`,
    ),
    db.prepare(
      `SELECT al.txn_id AS txnId, al.currency, al.person, al.share_minor AS shareMinor
       FROM allocation al
       JOIN txn t ON t.id = al.txn_id
       WHERE t.finalized = 1`,
    ),
    db.prepare("SELECT value FROM app_meta WHERE key = 'balances_reconciled'"),
    db.prepare(liveOpeningSql),
  ])
  const accounts = (accountRows?.results ?? []) as AccountBalanceRow[]
  const postings = (postingRows?.results ?? []) as AssetPostingRow[]
  const allocations = (allocationRows?.results ?? []) as AllocationRow[]
  const [reconciliation] = (metaRows?.results ?? []) as { value: string }[]
  const [liveOpening] = (openingRows?.results ?? []) as { id: string }[]
  const liveOpeningId = liveOpening?.id ?? null

  const ledgerAccounts = new Map<string, LedgerAccount>()
  const transactions = new Map<string, TransactionState>()
  const minorByAccount = new Map<string, number>()
  for (const posting of postings) {
    // The opening's figures already have it.
    if (beforeOpeningNow(posting, liveOpeningId) === 'included') continue
    minorByAccount.set(
      posting.accountId,
      addSafe(minorByAccount.get(posting.accountId) ?? 0, posting.amountMinor),
    )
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

    const transaction = transactions.get(posting.txnId) ?? {
      id: posting.txnId,
      date: posting.date,
      kind: posting.txnKind,
      reversedById: posting.reversedById,
      // Included entries were left out above.
      beforeOpening: null,
      postings: [],
      allocations: [],
    }
    transaction.postings.push({
      accountId: posting.accountId,
      amountMinor: posting.amountMinor,
      currency: posting.currency,
    })
    transactions.set(posting.txnId, transaction)
  }

  for (const allocation of allocations) {
    // Every entry has postings, so one that is missing here was left out above.
    const transaction = transactions.get(allocation.txnId)
    if (!transaction) continue
    transaction.allocations.push({
      currency: allocation.currency,
      person: allocation.person,
      shareMinor: allocation.shareMinor,
    })
  }

  const iouByCurrency = new Map<Currency, number>(currencies.map((currency) => [currency, 0]))
  for (const transaction of transactions.values()) {
    const deltas = calculateIouDeltas(transaction, ledgerAccounts)
    for (const currency of currencies) {
      iouByCurrency.set(currency, addSafe(iouByCurrency.get(currency) ?? 0, deltas[currency]))
    }
  }

  const accountBalances = accounts.map((account) => ({
    ...account,
    minor: minorByAccount.get(account.id) ?? 0,
  }))
  const poolByCurrency = new Map<Currency, number>(currencies.map((currency) => [currency, 0]))
  for (const account of accountBalances) {
    if (account.owner === 'P') {
      poolByCurrency.set(
        account.currency,
        addSafe(poolByCurrency.get(account.currency) ?? 0, account.minor),
      )
    }
  }

  const newestFirst = [...transactions.values()]
  const openingDate = newestFirst.find(({ id }) => id === liveOpeningId)?.date ?? null
  const since = debtSince(
    newestFirst,
    (entry) => calculateIouDeltas(entry, ledgerAccounts),
    openingDate,
  )
  const iou = currencies.map((currency) => {
    const minor = iouByCurrency.get(currency) ?? 0
    return { currency, minor, ...(minor === 0 ? {} : { since: since[currency] }) }
  })

  return balancesResponseSchema.parse({
    provisional: reconciliation?.value !== 'true' && liveOpeningId === null,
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
