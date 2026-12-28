import type { ObligationListItem } from '@finance-wolf/shared'
import { accountKey } from '../../lib/accounts'
import { shortDate } from '../../lib/dates'
import { formatMoney } from '../../lib/money'

type Translate = (key: string, named?: Record<string, unknown>) => string

export function dueLabel(
  t: Translate,
  item: Pick<ObligationListItem, 'status' | 'dueDate'>,
): string {
  const key = item.status === 'overdue' ? 'wasDue' : 'due'
  return t(`obligations.${key}`, { date: shortDate(item.dueDate) })
}

export function moneyLabel(
  t: Translate,
  minor: number | null,
  currency: ObligationListItem['currency'],
): string {
  return minor === null ? t('obligations.amountPending') : formatMoney(minor, currency)
}

export function accountLabel(t: Translate, code: string): string {
  const key = accountKey(code)
  return key ? t(`obligations.accounts.${key}`) : code
}
