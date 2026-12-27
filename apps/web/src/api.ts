import {
  balancesResponseSchema,
  type BalancesResponse,
  type Currency,
  type PresetTransactionRequest,
} from '@finance-wolf/shared'

export type AccountKind = 'asset' | 'income' | 'expense' | 'fx' | 'equity'
export type AccountOwner = 'C' | 'D' | 'P' | null

export type Account = {
  id: string
  code: string
  kind: AccountKind
  owner: AccountOwner
  currency: Currency
  archived: boolean
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isAccount(value: unknown): value is Account {
  if (!isRecord(value)) return false
  return (
    typeof value.id === 'string' &&
    typeof value.code === 'string' &&
    ['asset', 'income', 'expense', 'fx', 'equity'].includes(String(value.kind)) &&
    [null, 'C', 'D', 'P'].includes(value.owner as AccountOwner) &&
    ['ARS', 'USD', 'EUR'].includes(String(value.currency)) &&
    typeof value.archived === 'boolean'
  )
}

async function requestJson(url: string, init?: RequestInit): Promise<unknown> {
  const response = await fetch(url, init)
  if (!response.ok) throw new Error(`Request failed with status ${response.status}`)
  return response.json()
}

export async function fetchAccounts(): Promise<Account[]> {
  const body = await requestJson('/api/accounts')
  if (!Array.isArray(body) || !body.every(isAccount)) {
    throw new Error('The account response is invalid')
  }
  return body
}

export async function postTransaction(request: PresetTransactionRequest): Promise<void> {
  await requestJson('/api/transactions', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(request),
  })
}

export async function fetchBalances(): Promise<BalancesResponse> {
  const body = await requestJson('/api/balances')
  const parsed = balancesResponseSchema.safeParse(body)
  if (!parsed.success) throw new Error('Invalid balance response')
  return parsed.data
}
