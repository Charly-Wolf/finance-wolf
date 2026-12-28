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
