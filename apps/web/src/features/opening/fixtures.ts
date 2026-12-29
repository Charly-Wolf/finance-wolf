import type { Account } from '../../lib/api'

const id = (value: number) => `00000000-0000-4000-8000-${String(value).padStart(12, '0')}`

function account(
  number: number,
  code: string,
  kind: Account['kind'],
  owner: Account['owner'],
  currency: Account['currency'],
): Account {
  return { id: id(number), code, kind, owner, currency, archived: false }
}

export const accounts: Account[] = [
  account(1, 'C:Galicia:ARS', 'asset', 'C', 'ARS'),
  account(2, 'P:BancoNacion:ARS', 'asset', 'P', 'ARS'),
  account(3, 'C:BancoNacion:USD:Carlos', 'asset', 'C', 'USD'),
  account(4, 'C:Unreconciled:ARS', 'asset', 'C', 'ARS'),
  account(5, 'D:Unreconciled:ARS', 'asset', 'D', 'ARS'),
  { ...account(6, 'C:MercadoPago:ARS', 'asset', 'C', 'ARS'), archived: true },
  account(7, 'P:Sierra:ARBA', 'expense', null, 'ARS'),
  account(8, 'Equity:Opening:ARS', 'equity', null, 'ARS'),
  account(9, 'Equity:Opening:USD', 'equity', null, 'USD'),
  account(10, 'Equity:Opening:EUR', 'equity', null, 'EUR'),
  account(11, 'D:BancoNacion:USD:Daniela', 'asset', 'D', 'USD'),
]

export const accountId = id
