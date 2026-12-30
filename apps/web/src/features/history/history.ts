import {
  debtTimeline,
  isCommonForeignAccount,
  presetFromTransaction,
  splitPoolAmount,
  type Currency,
  type IouDeltas,
  type ListedTransaction,
  type LiveOpening,
} from '@finance-wolf/shared'
import { categoryLook, type Tone } from '../../components/categoryLook'
import type { Account } from '../../lib/api'
import { toLedgerAccounts, transactionIouDeltas } from '../../lib/iouEffect'
import type { MovementValues, OpeningAnswer } from '../../lib/quickAdd'

/** Why the opening refused a corrected entry. */
export type OpeningRefusal =
  'errors.beforeCutoff' | 'beforeOpening.answer' | 'beforeOpening.changed' | 'beforeOpening.removed'

export type Money = { currency: Currency; minor: number }

type Look = {
  name: ReturnType<typeof categoryLook>['name'] | 'swap' | 'dollar' | 'scale'
  tone: Tone
}

export type HistoryRowModel = {
  id: string
  date: string
  description: string
  voided: boolean
  isPayment: boolean
  /** Money taken from the common account by one of the two. */
  isWithdrawal: boolean
  /** What an expense was for. */
  category: Account['category']
  /** What an income was. */
  concept: string | undefined
  isSettlement: boolean
  isOpening: boolean
  /** Set for an entry dated on or before the opening, as it counts today. */
  beforeOpening: ListedTransaction['beforeOpening']
  isIncome: boolean
  isPurchase: boolean
  /** Spent or earned; undefined when the money only moved or was declared. */
  sign: 'in' | 'out' | undefined
  look: Look
  /** Pesos per dollar of a purchase. */
  rate: string | undefined
  amounts: Money[]
  /** What the opening says each account had; empty for any other entry. */
  balances: (Money & { code: string })[]
  /** Codes of the asset accounts that paid and that received. */
  from: string[]
  to: string[]
  split: 'shared' | 'carlos' | 'daniela' | undefined
  /** Change in what Daniela owes Carlos; undefined when it cannot be derived. */
  effects: Money[] | undefined
  /** The debt there was on its date, before it; undefined when it does not count. */
  debtBefore: IouDeltas | undefined
  /** The debt now without it, which a correction starts from. */
  debtWithout: IouDeltas
  /** Values to prefill the form; undefined when the entry can only be voided. */
  editable: MovementValues | undefined
  /** It could be edited, but it is marked as earlier than an opening and none is live. */
  needsOpening: boolean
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

function usedBy({ postings }: ListedTransaction, accounts: Account[]): Account[] {
  return accounts.filter((account) => postings.some((p) => p.accountId === account.id))
}

/** The icon of the category; what is not an expense has its own. */
function lookOf(transaction: ListedTransaction, accounts: Account[]): Look {
  const { kind } = transaction
  const used = usedBy(transaction, accounts)
  if (kind === 'expense') {
    return categoryLook(used.find((account) => account.category)?.category?.icon ?? 'more')
  }
  if (kind === 'income') {
    const icon = used.find((account) => account.concept)?.concept?.icon ?? 'wallet'
    return { name: categoryLook(icon).name, tone: 'doc' }
  }
  if (kind === 'fx') return { name: 'dollar', tone: 'work' }
  return { name: kind === 'opening' ? 'scale' : 'swap', tone: 'work' }
}

const signs: Partial<Record<ListedTransaction['kind'], 'in' | 'out'>> = {
  income: 'in',
  expense: 'out',
}

function editableValues(
  transaction: ListedTransaction,
  accounts: Account[],
  opening: LiveOpening | null | undefined,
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
  return {
    ...preset,
    date: transaction.date,
    description: transaction.description,
    ...openingAnswer(transaction, opening),
  }
}

/** The answer the entry counts with today, so an edit starts from it and keeps it. */
function openingAnswer(
  { beforeOpening }: ListedTransaction,
  opening: LiveOpening | null | undefined,
): OpeningAnswer {
  if (beforeOpening === null) return {}
  // Listed as forgotten only while the opening it was missing from is the live one.
  return beforeOpening === 'forgotten' && opening
    ? { beforeOpening, openingId: opening.id }
    : { beforeOpening }
}

function toRow(
  transaction: ListedTransaction,
  accounts: Account[],
  opening: LiveOpening | null | undefined,
): Omit<HistoryRowModel, 'debtBefore' | 'debtWithout'> {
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

  const used = usedBy(transaction, accounts)
  const editable = editableValues(transaction, accounts, opening)
  const needsOpening = !!editable && transaction.beforeOpening !== null && opening === null

  return {
    id: transaction.id,
    date: transaction.date,
    description: transaction.description,
    voided: transaction.reversedById !== null,
    isPayment: transaction.instanceId !== null,
    isWithdrawal:
      transaction.kind === 'transfer' &&
      [...from].some((code) => code.startsWith('P:')) &&
      [...to].some((code) => !code.startsWith('P:')),
    category: used.find((account) => account.category)?.category,
    concept: used.find((account) => account.concept)?.concept?.name,
    isSettlement: transaction.kind === 'settlement',
    isOpening: transaction.kind === 'opening',
    beforeOpening: transaction.beforeOpening,
    isIncome: transaction.kind === 'income',
    isPurchase,
    sign: signs[transaction.kind],
    look: lookOf(transaction, accounts),
    rate: isPurchase ? (transaction.fxRate ?? undefined) : undefined,
    amounts: listed,
    balances:
      transaction.kind === 'opening'
        ? transaction.postings.flatMap(({ accountId, amountMinor, currency }) => {
            const account = accounts.find((candidate) => candidate.id === accountId)
            return account?.kind === 'asset'
              ? [{ code: account.code, currency, minor: amountMinor }]
              : []
          })
        : [],
    from: [...from],
    to: [...to],
    // The opening's shares only encode the declared debt; they are not a split.
    split: transaction.kind === 'opening' ? undefined : splitOf(shares),
    effects:
      deltas &&
      (['ARS', 'USD', 'EUR'] as const)
        .filter((currency) => deltas[currency] !== 0)
        .map((currency) => ({ currency, minor: deltas[currency] })),
    editable: needsOpening ? undefined : editable,
    needsOpening,
  }
}

/** Entries as listed; reversals are shown through the entry they void. */
export function historyRows(
  /** Every entry, newest first: the debt on a date comes from all before it. */
  transactions: ListedTransaction[],
  accounts: Account[],
  /** Null when none is live; left out when it could not be read. */
  opening?: LiveOpening | null,
): HistoryRowModel[] {
  const deltaOf = (transaction: ListedTransaction) => transactionIouDeltas(transaction, accounts)
  const { before, total } = debtTimeline(transactions, deltaOf)
  return transactions
    .filter((transaction) => transaction.kind !== 'reversal')
    .map((transaction) => {
      const debtBefore = before.get(transaction.id)
      const delta = debtBefore && deltaOf(transaction)
      const without = (currency: Currency) => total[currency] - (delta?.[currency] ?? 0)
      return {
        ...toRow(transaction, accounts, opening),
        debtBefore,
        debtWithout: { ARS: without('ARS'), USD: without('USD'), EUR: without('EUR') },
      }
    })
}
