import {
  buildOpening,
  isCommonForeignAccount,
  isPrivateAccount,
  type CreateTransactionRequest,
  type Currency,
  type OpeningFigures,
} from '@finance-wolf/shared'
import { accountKey } from '../../lib/accounts'
import type { Account } from '../../lib/api'
import { toLedgerAccounts } from '../../lib/iouEffect'
import { minorToAmountInput, parseAmountMinor } from '../../lib/money'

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

export type OpeningFormError = 'amount' | 'belowZero' | 'date' | 'empty'

const bankOrder = ['galicia', 'mercadoPago', 'bancoNacion', 'shared', 'danielaBancoNacion']

function bankRank(code: string): number {
  return bankOrder.indexOf(accountKey(code) ?? '')
}

/**
 * Accounts whose real balance can be declared; unreconciled ones are placeholders. One that the
 * live opening already has a figure for (`stated`) is always among them, so it is not dropped.
 */
export function openingAccounts(
  accounts: readonly Account[],
  {
    stated = new Set(),
    hidePrivate = false,
  }: { stated?: ReadonlySet<string>; hidePrivate?: boolean } = {},
): Account[] {
  return accounts
    .filter(
      (account) =>
        account.kind === 'asset' &&
        !(hidePrivate && isPrivateAccount(account.code)) &&
        (stated.has(account.id) ||
          (!account.archived &&
            !isCommonForeignAccount(account) &&
            !account.code.includes(':Unreconciled:'))),
    )
    .sort((a, b) => bankRank(a.code) - bankRank(b.code) || a.code.localeCompare(b.code))
}

/** A balance that the forgotten entries left below zero is shown with a minus sign. */
export const isBelowZero = (typed: string | undefined) => /^\s*[-−]/.test(typed ?? '')

const figureText = (minor: number) =>
  minor === 0 ? '' : `${minor < 0 ? '−' : ''}${minorToAmountInput(minor)}`

/**
 * Fills the form with the live figures. After a `previous` reading of the same opening only what
 * changed is written, so that what was typed elsewhere stays.
 */
export function fillForm(
  form: OpeningForm,
  figures: OpeningFigures,
  accountIds: readonly string[],
  previous?: OpeningFigures,
): void {
  const before = previous?.id === figures.id ? previous : undefined
  if (!before) form.date = figures.date
  const balanceIn = (read: OpeningFigures, id: string) =>
    read.balances.find(({ accountId }) => accountId === id)?.amountMinor ?? 0
  for (const id of accountIds) {
    const minor = balanceIn(figures, id)
    if (!before || balanceIn(before, id) !== minor) form.balances[id] = figureText(minor)
  }
  for (const currency of currencies) {
    const minor = figures.iou[currency] ?? 0
    if (before && (before.iou[currency] ?? 0) === minor) continue
    form.iou[currency] = {
      owes: minor < 0 ? 'carlos' : 'daniela',
      amount: figureText(Math.abs(minor)),
    }
  }
}

/** Whether two readings state the same about the accounts on screen and the debt. */
export function sameFigures(
  a: OpeningFigures,
  b: OpeningFigures,
  accountIds: readonly string[],
): boolean {
  const summary = (read: OpeningFigures) =>
    JSON.stringify([
      read.id,
      read.balances.filter(({ accountId }) => accountIds.includes(accountId)),
      currencies.map((currency) => read.iou[currency] ?? 0),
    ])
  return summary(a) === summary(b)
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

  if (Object.values(form.balances).some(isBelowZero)) return { error: 'belowZero' }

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
