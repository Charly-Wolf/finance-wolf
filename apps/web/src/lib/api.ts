import {
  balancesResponseSchema,
  bankCheckListSchema,
  bankCheckSchema,
  settingsSchema,
  type Settings,
  type SettingsPatch,
  categoryGroupListSchema,
  categoryGroupSchema,
  categoryListSchema,
  incomeConceptListSchema,
  liveOpeningResponseSchema,
  obligationListItemSchema,
  pulseResponseSchema,
  rotationTurnSchema,
  transactionListSchema,
  type BalancesResponse,
  type BankCheck,
  type Category,
  type CategoryGroup,
  type CategoryGroupEntry,
  type UsedBy,
  type CreateBankCheckRequest,
  type CreateCategoryRequest,
  type CreateTransactionRequest,
  type Currency,
  type ListedTransaction,
  type LastBankCheck,
  type LiveOpening,
  type ObligationListItem,
  type ObligationResponsible,
  type PayObligationRequest,
  type PulseResponse,
  type ReplaceTransactionRequest,
  type ReversalRequest,
  type SkipObligationRequest,
  type UpdateCategoryRequest,
  type CreateIncomeConceptRequest,
  type IncomeConcept,
  type UpdateIncomeConceptRequest,
  movementPageSchema,
  type MovementPage,
  type MovementsQuery,
  transcriptionSchema,
} from '@finance-wolf/shared'
import { apiFetch } from './apiFetch'

export type AccountKind = 'asset' | 'income' | 'expense' | 'fx' | 'equity'
export type AccountOwner = 'C' | 'D' | 'P' | null

export type Account = {
  id: string
  code: string
  kind: AccountKind
  owner: AccountOwner
  currency: Currency
  archived: boolean
  /** Only on expense accounts that belong to a category. */
  category?:
    | {
        name: string
        group: CategoryGroup
        /** The group's name, and its place in the lists. */
        groupName?: string | undefined
        groupOrder?: number | undefined
        icon: string
        turns: boolean
        usedBy?: UsedBy | undefined
      }
    | undefined
  /** Only on income accounts that belong to a concept. */
  concept?: { name: string; icon: string } | undefined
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
    typeof value.archived === 'boolean' &&
    (value.category === undefined ||
      (isRecord(value.category) &&
        typeof value.category.name === 'string' &&
        typeof value.category.icon === 'string' &&
        typeof value.category.turns === 'boolean' &&
        categoryGroupSchema.safeParse(value.category.group).success)) &&
    (value.concept === undefined ||
      (isRecord(value.concept) &&
        typeof value.concept.name === 'string' &&
        typeof value.concept.icon === 'string'))
  )
}

export class RequestError extends Error {
  constructor(
    readonly status: number,
    /** The API's `error.code`, when the answer has one. */
    readonly code?: string,
  ) {
    super(`Request failed with status ${status}`)
  }
}

/** The write was refused because its date is covered by the opening balances. */
export function isBeforeCutoff(error: unknown): boolean {
  return error instanceof RequestError && error.code === 'before_cutoff'
}

/** The write was refused over its opening answer: missing, or given about another opening. */
export function isOpeningRefusal(error: unknown): boolean {
  return (
    isBeforeCutoff(error) || (error instanceof RequestError && error.code === 'not_before_cutoff')
  )
}

async function errorCode(response: Response): Promise<string | undefined> {
  // A proxy or Access may answer with something that is not JSON.
  const body: unknown = await response.json().catch(() => undefined)
  if (!isRecord(body) || !isRecord(body.error)) return undefined
  return typeof body.error.code === 'string' ? body.error.code : undefined
}

async function requestJson(url: string, init?: RequestInit): Promise<unknown> {
  const response = await apiFetch(url, init)
  if (!response.ok) throw new RequestError(response.status, await errorCode(response))
  if (response.status === 204) return undefined
  return response.json()
}

export async function fetchAccounts(): Promise<Account[]> {
  const body = await requestJson('/api/accounts')
  if (!Array.isArray(body) || !body.every(isAccount)) {
    throw new Error('The account response is invalid')
  }
  return body
}

/** The words of a recording. */
export async function transcribe(audio: string): Promise<string> {
  const body = await requestJson('/api/transcriptions', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ audio }),
    // A stalled connection must not leave the sheet waiting.
    signal: AbortSignal.timeout(30_000),
  })
  return transcriptionSchema.parse(body).text
}

export async function fetchOpening(): Promise<LiveOpening | null> {
  const parsed = liveOpeningResponseSchema.safeParse(await requestJson('/api/opening'))
  if (!parsed.success) throw new Error('Invalid opening response')
  return parsed.data.opening
}

export async function fetchCategories(): Promise<Category[]> {
  const parsed = categoryListSchema.safeParse(await requestJson('/api/categories'))
  if (!parsed.success) throw new Error('Invalid category response')
  return parsed.data
}

async function writeCategory(url: string, method: string, body?: unknown): Promise<void> {
  const response = await apiFetch(url, {
    method,
    ...(body === undefined
      ? {}
      : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
  })
  if (!response.ok) throw new RequestError(response.status, await errorCode(response))
}

export const createCategory = (request: CreateCategoryRequest) =>
  writeCategory('/api/categories', 'POST', request)

export const updateCategory = (id: string, request: UpdateCategoryRequest) =>
  writeCategory(`/api/categories/${id}`, 'PATCH', request)

export const deleteCategory = (id: string) => writeCategory(`/api/categories/${id}`, 'DELETE')

export async function fetchCategoryGroups(): Promise<CategoryGroupEntry[]> {
  const parsed = categoryGroupListSchema.safeParse(await requestJson('/api/category-groups'))
  if (!parsed.success) throw new Error('Invalid category group response')
  return parsed.data
}

export const createCategoryGroup = (request: { id: string; name: string }) =>
  writeCategory('/api/category-groups', 'POST', request)

export const updateCategoryGroup = (id: string, request: { name: string }) =>
  writeCategory(`/api/category-groups/${id}`, 'PATCH', request)

export const deleteCategoryGroup = (id: string) =>
  writeCategory(`/api/category-groups/${id}`, 'DELETE')

export async function fetchIncomeConcepts(): Promise<IncomeConcept[]> {
  const parsed = incomeConceptListSchema.safeParse(await requestJson('/api/income-concepts'))
  if (!parsed.success) throw new Error('Invalid income concept response')
  return parsed.data
}

export const createIncomeConcept = (request: CreateIncomeConceptRequest) =>
  writeCategory('/api/income-concepts', 'POST', request)

export const updateIncomeConcept = (id: string, request: UpdateIncomeConceptRequest) =>
  writeCategory(`/api/income-concepts/${id}`, 'PATCH', request)

export const deleteIncomeConcept = (id: string) =>
  writeCategory(`/api/income-concepts/${id}`, 'DELETE')

export async function postTransaction(request: CreateTransactionRequest): Promise<void> {
  await requestJson('/api/transactions', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(request),
    // A stalled connection must end in an error: a new movement cannot be left while it saves.
    signal: AbortSignal.timeout(20_000),
  })
}

/** A page of the movements a filter leaves. */
export async function fetchMovements(query: MovementsQuery): Promise<MovementPage> {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) if (value) params.set(key, value)
  const search = params.size ? `?${params}` : ''
  const parsed = movementPageSchema.safeParse(await requestJson(`/api/movements${search}`))
  if (!parsed.success) throw new Error('Invalid movement response')
  return parsed.data
}

/** Without a range it lists every entry. */
export async function fetchTransactions(
  from?: string,
  to?: string,
  signal?: AbortSignal,
): Promise<ListedTransaction[]> {
  const range = from && to ? `?from=${from}&to=${to}` : ''
  const body = await requestJson(`/api/transactions${range}`, signal && { signal })
  const parsed = transactionListSchema.safeParse(body)
  if (!parsed.success) throw new Error('Invalid transaction response')
  return parsed.data
}

/** Whether an entry with this ID and date is stored. */
export async function isTransactionSaved(id: string, date: string): Promise<boolean> {
  const body = await requestJson(`/api/transactions?from=${date}&to=${date}`, {
    // The form stays locked while it waits.
    signal: AbortSignal.timeout(10_000),
  })
  const parsed = transactionListSchema.safeParse(body)
  if (!parsed.success) throw new Error('Invalid transaction response')
  return parsed.data.some((entry) => entry.id === id)
}

export async function reverseTransaction(id: string, request: ReversalRequest): Promise<void> {
  await requestJson(`/api/transactions/${id}/reverse`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(request),
  })
}

export async function replaceTransaction(
  id: string,
  request: ReplaceTransactionRequest,
): Promise<void> {
  await requestJson(`/api/transactions/${id}/replace`, {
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

/** The last check of each account that has one. */
export async function fetchBankChecks(): Promise<LastBankCheck[]> {
  const parsed = bankCheckListSchema.safeParse(await requestJson('/api/bank-checks'))
  if (!parsed.success) throw new Error('Invalid bank check response')
  return parsed.data
}

export async function postBankCheck(request: CreateBankCheckRequest): Promise<BankCheck> {
  const body = await requestJson('/api/bank-checks', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(request),
    // The sheet cannot be closed while it saves.
    signal: AbortSignal.timeout(20_000),
  })
  const parsed = bankCheckSchema.safeParse(body)
  if (!parsed.success) throw new Error('Invalid bank check response')
  return parsed.data
}

export async function fetchSettings(): Promise<Settings> {
  const parsed = settingsSchema.safeParse(await requestJson('/api/settings'))
  if (!parsed.success) throw new Error('Invalid settings response')
  return parsed.data
}

export async function putSettings(change: SettingsPatch): Promise<Settings> {
  const body = await requestJson('/api/settings', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(change),
    // The sheet cannot be closed while it saves.
    signal: AbortSignal.timeout(20_000),
  })
  const parsed = settingsSchema.safeParse(body)
  if (!parsed.success) throw new Error('Invalid settings response')
  return parsed.data
}

export async function fetchPulse(): Promise<PulseResponse> {
  const body = await requestJson('/api/pulse')
  const parsed = pulseResponseSchema.safeParse(body)
  if (!parsed.success) throw new Error('Invalid pulse response')
  return parsed.data
}

export async function fetchObligations(period: string): Promise<ObligationListItem[]> {
  const body = await requestJson(`/api/obligations?period=${encodeURIComponent(period)}`)
  const parsed = obligationListItemSchema.array().safeParse(body)
  if (!parsed.success) throw new Error('Invalid obligation response')
  return parsed.data
}

/** Whose turn the month is, or null without a rotation. */
export async function fetchRotationTurn(period: string): Promise<ObligationResponsible | null> {
  const body = await requestJson(`/api/rotation?period=${encodeURIComponent(period)}`)
  const parsed = rotationTurnSchema.safeParse(body)
  if (!parsed.success) throw new Error('Invalid rotation response')
  return parsed.data.responsible
}

export async function payObligation(
  instanceId: string,
  request: PayObligationRequest,
): Promise<void> {
  await requestJson(`/api/obligations/${instanceId}/pay`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(request),
  })
}

export async function skipObligation(
  instanceId: string,
  request: SkipObligationRequest,
): Promise<void> {
  await requestJson(`/api/obligations/${instanceId}/skip`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(request),
  })
}

export async function undoSkipObligation(instanceId: string): Promise<void> {
  await requestJson(`/api/obligations/${instanceId}/skip`, { method: 'DELETE' })
}
