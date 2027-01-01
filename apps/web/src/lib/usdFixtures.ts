import type { Account } from './api'

const account = (
  number: number,
  code: string,
  kind: Account['kind'],
  owner: Account['owner'],
  currency: Account['currency'],
): Account => ({
  id: `00000000-0000-4000-8000-${String(900 + number).padStart(12, '0')}`,
  code,
  kind,
  owner,
  currency,
  archived: false,
})

export const usdAccounts: Account[] = [
  account(1, 'P:BancoNacion:ARS', 'asset', 'P', 'ARS'),
  account(2, 'P:BancoNacion:USD:Shared', 'asset', 'P', 'USD'),
  account(3, 'C:BancoNacion:USD:Carlos', 'asset', 'C', 'USD'),
  account(4, 'D:BancoNacion:USD:Daniela', 'asset', 'D', 'USD'),
  account(5, 'FX:ARS', 'fx', null, 'ARS'),
  account(6, 'FX:USD', 'fx', null, 'USD'),
  account(7, 'D:Unreconciled:ARS', 'asset', 'D', 'ARS'),
]
