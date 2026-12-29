import {
  isCommonForeignAccount,
  presetFromTransaction,
  splitPoolAmount,
  type Currency,
  type ListedTransaction,
} from '@finance-wolf/shared'
import type { Account } from '../../lib/api'
import { toLedgerAccounts, transactionIouDeltas } from '../../lib/iouEffect'
import type { MovementValues } from '../../lib/quickAdd'

export type Money = { currency: Currency; minor: number }

export type HistoryRowModel = {
  id: string
  date: string
  description: string
  voided: boolean
  isPayment: boolean
  isSettlement: boolean
  isOpening: boolean
  /** Set for an entry dated on or before the opening, as it counts today. */
  beforeOpening: ListedTransaction['beforeOpening']
  isIncome: boolean
  isPurchase: boolean
  /** Pesos per dollar of a purchase. */
  rate: string | undefined
  amounts: Money[]
  /** Codes of the asset accounts that paid and that received. */
  from: string[]
  to: string[]
  split: 'shared' | 'carlos' | 'daniela' | undefined
  /** Change in what Daniela owes Carlos; undefined when it cannot be derived. */
  effects: Money[] | undefined
  /** Values to prefill the form; undefined when the entry can only be voided. */
  editable: MovementValues | undefined
}

function splitOf(allocations: ListedTransaction['allocations']): HistoryRowModel['split'] {
  const carlos = allocations.find((allocation) => allocation.person === 'C')
  const daniela = allocations.find((allocation) => allocation.person === 'D')
  // Only a single-currency entry has one split to name.
  if (allocations.length !== 2 || !carlos || !daniela) return undefined
  if (daniela.shareMinor === 0) return 'carlos'
  if (carlos.shareMinor === 0) return 'daniela'
  const total = carlos.shareMinor + daniela.shareMinor
  return splitPoolAmount(total).carlosMinor === carlos.shareMinor ? 'shared' : undefined
}

function editableValues(
  transaction: ListedTransaction,
  accounts: Account[],
): MovementValues | undefined {
  // Voided entries are history, and obligation payments are undone, not edited.
  if (transaction.reversedById !== null || transaction.instanceId !== null) return undefined
  // The form no longer offers common dollars, so it could not show where this one came from.
  const usedCommon = transaction.postings.some((posting) =>
    accounts.some((account) => account.id === posting.accountId && isCommonForeignAccount(account)),
  )
  if (usedCommon) return undefined
  const preset = presetFromTransaction(transaction, toLedgerAccounts(accounts))
  if (!preset) return undefined
  // The form only offers the shared concepts, so it could not show any other.
  if (preset.preset === 'shared-income') {
    const concept = accounts.find((account) => account.id === preset.incomeAccountId)
    if (!concept?.code.startsWith('P:')) return undefined
  }
  return { ...preset, date: transaction.date, description: transaction.description }
}

function toRow(transaction: ListedTransaction, accounts: Account[]): HistoryRowModel {
  const amounts = new Map<Currency, number>()
  const from = new Set<string>()
  const to = new Set<string>()
  for (const { accountId, amountMinor, currency } of transaction.postings) {
    if (amountMinor > 0) amounts.set(currency, (amounts.get(currency) ?? 0) + amountMinor)
    const account = accounts.find((candidate) => candidate.id === accountId)
    if (account?.kind === 'asset') (amountMinor < 0 ? from : to).add(account.code)
  }
  const deltas = transactionIouDeltas(transaction, accounts)

  // Dollars must arrive in an account of someone's: a sale also has both currencies.
  const bought = transaction.postings.some(
    ({ accountId, amountMinor, currency }) =>
      currency === 'USD' &&
      amountMinor > 0 &&
      accounts.some((account) => account.id === accountId && account.kind === 'asset'),
  )
  const isPurchase = transaction.kind === 'fx' && amounts.has('ARS') && bought
  // A purchase has one split per currency; the pesos are what can change the debt.
  const shares = isPurchase
    ? transaction.allocations.filter((allocation) => allocation.currency === 'ARS')
    : transaction.allocations
  const listed = [...amounts].map(([currency, minor]) => ({ currency, minor }))
  // What was bought comes first.
  if (isPurchase) listed.sort((a, b) => Number(b.currency === 'USD') - Number(a.currency === 'USD'))

  return {
    id: transaction.id,
    date: transaction.date,
    description: transaction.description,
    voided: transaction.reversedById !== null,
    isPayment: transaction.instanceId !== null,
    isSettlement: transaction.kind === 'settlement',
    isOpening: transaction.kind === 'opening',
    beforeOpening: transaction.beforeOpening,
    isIncome: transaction.kind === 'income',
    isPurchase,
    rate: isPurchase ? (transaction.fxRate ?? undefined) : undefined,
    amounts: listed,
    from: [...from],
    to: [...to],
    // The opening's shares only encode the declared debt; they are not a split.
    split: transaction.kind === 'opening' ? undefined : splitOf(shares),
    effects:
      deltas &&
      (['ARS', 'USD', 'EUR'] as const)
        .filter((currency) => deltas[currency] !== 0)
        .map((currency) => ({ currency, minor: deltas[currency] })),
    editable: editableValues(transaction, accounts),
  }
}

/** Entries as listed; reversals are shown through the entry they void. */
export function historyRows(
  transactions: ListedTransaction[],
  accounts: Account[],
): HistoryRowModel[] {
  return transactions
    .filter((transaction) => transaction.kind !== 'reversal')
    .map((transaction) => toRow(transaction, accounts))
}
