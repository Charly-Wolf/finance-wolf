import type { Person } from '@finance-wolf/shared'

export type AccountKey =
  | 'galicia'
  | 'mercadoPago'
  | 'bancoNacion'
  | 'carlosUnreconciled'
  | 'shared'
  | 'danielaUnreconciled'
  | 'danielaBancoNacion'

const keysByPrefix: [string, AccountKey][] = [
  ['C:Galicia:', 'galicia'],
  ['C:MercadoPago:', 'mercadoPago'],
  ['C:BancoNacion:', 'bancoNacion'],
  ['C:Unreconciled:', 'carlosUnreconciled'],
  ['P:BancoNacion:', 'shared'],
  ['D:Unreconciled:', 'danielaUnreconciled'],
  ['D:BancoNacion:', 'danielaBancoNacion'],
]

/** Translation key of a known account; each screen decides what to show for it. */
export function accountKey(code: string): AccountKey | undefined {
  return keysByPrefix.find(([prefix]) => code.startsWith(prefix))?.[1]
}

/** Names written as "Mi …" or by the other one's name, which change when Daniela looks. */
const ownershipNames: readonly AccountKey[] = ['galicia', 'mercadoPago', 'bancoNacion']

/** Message key naming a known account on a screen, as `viewer` should read it. */
export function accountMessage(screen: string, code: string, viewer: Person): string | undefined {
  const key = accountKey(code)
  if (!key) return undefined
  // Her own pesos are in her Galicia; her other currencies are not in a named bank.
  if (key === 'danielaUnreconciled' && code.endsWith(':ARS')) {
    return `danielaPesos.${viewer === 'D' ? 'mine' : 'theirs'}`
  }
  const theirs = viewer === 'D' && ownershipNames.includes(key)
  return theirs ? `viewerAccounts.${key}` : `${screen}.accounts.${key}`
}

export type Bank = 'common' | 'galicia' | 'mercadoPago'

/** The logo and initials an account is chosen by. */
export function accountBrand(code: string): { bank?: Bank; people: Person[] } {
  const key = accountKey(code)
  if (key === 'shared') return { bank: 'common', people: ['C', 'D'] }
  const people: Person[] = [code.startsWith('D:') ? 'D' : 'C']
  if (key === 'galicia' || key === 'mercadoPago') return { bank: key, people }
  // Her own pesos are in her Galicia.
  if (key === 'danielaUnreconciled' && code.endsWith(':ARS')) return { bank: 'galicia', people }
  return { people }
}

/** The common account first, so its button stays in place whatever else is offered. */
export function commonFirst<T extends { code: string }>(accounts: readonly T[]): T[] {
  const rank = (account: T) => (account.code.startsWith('P:') ? 0 : 1)
  return [...accounts].sort((a, b) => rank(a) - rank(b))
}
