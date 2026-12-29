import type { Currency, Person } from '@finance-wolf/shared'
import { accountKey, accountMessage } from '../../lib/accounts'

type Translate = (key: string, values?: Record<string, string>) => string

export function accountLabel(t: Translate, code: string, viewer: Person): string {
  const message = accountMessage('balances', code, viewer)
  return message ? t(message) : code
}

/** Under "Mis cuentas" the owner is known, and the currency tells two accounts of a bank apart. */
export function myAccountLabel(
  t: Translate,
  account: { readonly code: string; readonly currency: Currency },
  viewer: Person,
): string {
  const { code, currency } = account
  const key = viewer === 'C' ? accountKey(code) : undefined
  if (key === 'galicia') return t('balances.myAccounts.galicia', { currency })
  if (key === 'mercadoPago') {
    const foreign = currency !== 'ARS'
    return t(`balances.myAccounts.${foreign ? 'mercadoPagoForeign' : 'mercadoPago'}`, { currency })
  }
  return accountLabel(t, code, viewer)
}
