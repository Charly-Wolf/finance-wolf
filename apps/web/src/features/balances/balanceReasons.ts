import type { Currency, ListedTransaction } from '@finance-wolf/shared'
import type { Account } from '../../lib/api'
import { transactionIouDeltas } from '../../lib/iouEffect'

export type WhyRow = {
  id: string
  date: string
  description: string
  icon: 'wallet' | 'swap' | 'repeat' | 'briefcase'
  /** Codes of the asset accounts that paid and that received. */
  from: string[]
  to: string[]
  /** Change in what Daniela owes Carlos. */
  minor: number
}

export type WhyBlock = {
  currency: Currency
  rows: WhyRow[]
  /** What the movements that are not listed add up to. */
  earlierMinor: number
  totalMinor: number
}

const SHOWN = 5

function iconOf(kind: ListedTransaction['kind']): WhyRow['icon'] {
  if (kind === 'opening') return 'wallet'
  if (kind === 'settlement') return 'swap'
  return kind === 'fx' ? 'repeat' : 'briefcase'
}

function toRow(transaction: ListedTransaction, accounts: Account[], minor: number): WhyRow {
  const from = new Set<string>()
  const to = new Set<string>()
  // The opening states where money is; it did not move there.
  if (transaction.kind !== 'opening') {
    for (const { accountId, amountMinor } of transaction.postings) {
      const account = accounts.find((candidate) => candidate.id === accountId)
      if (account?.kind === 'asset') (amountMinor < 0 ? from : to).add(account.code)
    }
  }
  return {
    id: transaction.id,
    date: transaction.date,
    description: transaction.description,
    icon: iconOf(transaction.kind),
    from: [...from],
    to: [...to],
    minor,
  }
}

/**
 * The movements behind each debt, newest first as listed. The totals are the API's, so the rows
 * and the carried amount always add up to the balance shown above them.
 */
export function balanceReasons(
  iou: readonly { currency: Currency; minor: number }[],
  transactions: ListedTransaction[],
  accounts: Account[],
): WhyBlock[] {
  // A voided entry and its reversal cancel out, and the opening already has an included one, so
  // none of them explains anything.
  const live = transactions
    .filter(
      (transaction) =>
        transaction.kind !== 'reversal' &&
        transaction.reversedById === null &&
        transaction.beforeOpening !== 'included',
    )
    .map((transaction) => ({ transaction, deltas: transactionIouDeltas(transaction, accounts) }))

  return (['ARS', 'USD', 'EUR'] as const).flatMap((currency) => {
    const totalMinor = iou.find((balance) => balance.currency === currency)?.minor ?? 0
    if (totalMinor === 0) return []

    const rows = live
      .flatMap(({ transaction, deltas }) => {
        const minor = deltas?.[currency] ?? 0
        return minor === 0 ? [] : [toRow(transaction, accounts, minor)]
      })
      .slice(0, SHOWN)
    const earlierMinor = rows.reduce((rest, row) => rest - row.minor, totalMinor)
    return [{ currency, rows, earlierMinor, totalMinor }]
  })
}
