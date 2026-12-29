import type { ObligationListItem, Person } from '@finance-wolf/shared'
import { accountMessage } from '../../lib/accounts'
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

export function accountLabel(t: Translate, code: string, viewer: Person): string {
  const message = accountMessage('obligations', code, viewer)
  return message ? t(message) : code
}
