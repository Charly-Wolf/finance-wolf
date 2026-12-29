import {
  buildOpening,
  isCommonForeignAccount,
  type CreateTransactionRequest,
  type Currency,
  type ListedTransaction,
} from '@finance-wolf/shared'
import { accountKey } from '../../lib/accounts'
import type { Account } from '../../lib/api'
import { toLedgerAccounts } from '../../lib/iouEffect'
import { parseAmountMinor } from '../../lib/money'

export const currencies = ['ARS', 'USD', 'EUR'] as const

export type Debtor = 'daniela' | 'carlos'

export type OpeningForm = {
  date: string
  /** Typed amounts by account ID; a missing or empty one is zero. */
  balances: Record<string, string>
  iou: Record<Currency, { owes: Debtor; amount: string }>
}

export type OpeningValues = {
  date: string
  balances: { accountId: string; amountMinor: number }[]
  /** What Daniela owes Carlos; negative when Carlos owes Daniela. */
  iou: Partial<Record<Currency, number>>
}

export type OpeningFormError = 'amount' | 'date' | 'empty'

const bankOrder = ['galicia', 'mercadoPago', 'bancoNacion', 'shared']

function bankRank(code: string): number {
  return bankOrder.indexOf(accountKey(code) ?? '')
}

/** Accounts whose real balance can be declared; unreconciled ones are placeholders. */
export function openingAccounts(accounts: readonly Account[]): Account[] {
  return accounts
    .filter(
      (account) =>
        account.kind === 'asset' &&
        (account.owner === 'C' || account.owner === 'P') &&
        !account.archived &&
        !isCommonForeignAccount(account) &&
        !account.code.includes(':Unreconciled:'),
    )
    .sort((a, b) => bankRank(a.code) - bankRank(b.code) || a.code.localeCompare(b.code))
}

function typedAmount(value: string): number | undefined {
  // `parseAmountMinor` only takes positive amounts.
  if (/^\s*(0([.,]0{1,2})?)?\s*$/.test(value)) return 0
  return parseAmountMinor(value)
}

export function readOpening(
  form: OpeningForm,
  today: string,
): { values: OpeningValues } | { error: OpeningFormError } {
  if (!form.date || form.date > today) return { error: 'date' }

  const balances: OpeningValues['balances'] = []
  for (const [accountId, typed] of Object.entries(form.balances)) {
    const amountMinor = typedAmount(typed)
    if (amountMinor === undefined) return { error: 'amount' }
    if (amountMinor !== 0) balances.push({ accountId, amountMinor })
  }

  const iou: OpeningValues['iou'] = {}
  for (const currency of currencies) {
    const { owes, amount } = form.iou[currency]
    const minor = typedAmount(amount)
    if (minor === undefined) return { error: 'amount' }
    if (minor !== 0) iou[currency] = owes === 'daniela' ? minor : -minor
  }

  if (balances.length === 0 && Object.keys(iou).length === 0) return { error: 'empty' }
  return { values: { date: form.date, balances, iou } }
}

export function buildOpeningRequest(
  values: OpeningValues,
  { id, description, accounts }: { id: string; description: string; accounts: readonly Account[] },
): CreateTransactionRequest {
  const equityAccountIds: Partial<Record<Currency, string>> = {}
  for (const account of accounts) {
    if (account.code === `Equity:Opening:${account.currency}`) {
      equityAccountIds[account.currency] = account.id
    }
  }
  const { postings, allocations } = buildOpening(
    { balances: values.balances, iou: values.iou, equityAccountIds },
    toLedgerAccounts(accounts),
  )
  return {
    id,
    date: values.date,
    description,
    kind: 'opening',
    postings: postings.map((posting) => ({ ...posting })),
    allocations: allocations.map((allocation) => ({ ...allocation })),
  }
}

export function findLiveOpening(
  transactions: readonly ListedTransaction[],
): ListedTransaction | undefined {
  return transactions.find(
    (transaction) => transaction.kind === 'opening' && transaction.reversedById === null,
  )
}
