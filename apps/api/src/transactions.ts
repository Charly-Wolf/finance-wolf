import {
  beforeOpeningNow,
  buildPreset,
  createTransactionRequestSchema,
  openingProblem,
  presetProblem,
  replaceTransactionRequestSchema,
  reverseTransaction,
  reversalRequestSchema,
  todayInBuenosAires,
  transactionListQuerySchema,
  usesCommonForeignMoney,
  validateTransaction,
  type Allocation,
  type BeforeOpening,
  type CodedAccount,
  type Currency,
  type CreateTransactionRequest,
  type LedgerPosting,
  type LedgerTransaction,
  type PresetTransactionRequest,
  type TransactionPresetInput,
} from '@finance-wolf/shared'
import { Hono, type Context } from 'hono'
import type { AuthBindings, AuthVariables } from './auth'
import { liveOpeningSql, readLiveOpeningId } from './opening'
import { keepHiddenBalances, visibleTransactions } from './privacy'

type RouteEnv = {
  Bindings: Env & AuthBindings
  Variables: AuthVariables
}

type AccountRow = {
  id: string
  code: string
  kind: 'asset' | 'income' | 'expense' | 'fx' | 'equity'
  owner: 'C' | 'D' | 'P' | null
  currency: Currency
  archived: number
}

type LedgerAccountRow = {
  id: string
  code: string
  kind: AccountRow['kind']
  owner: AccountRow['owner']
  currency: Currency
}

type TransactionRow = {
  id: string
  date: string
  kind: 'expense' | 'income' | 'transfer' | 'fx' | 'settlement' | 'reversal' | 'opening'
  description: string
  fx_rate: string | null
  fx_source: string | null
  instance_id: string | null
  reverses_id: string | null
  reversed_by_id: string | null
  before_opening: BeforeOpening | null
  opening_id: string | null
  live_opening_id: string | null
  finalized: number
  created_by: string
  created_at: string
}

type TransactionState = {
  request_hash: string | null
  finalized: number
}

type PostingRow = {
  txn_id: string
  account_id: string
  amount_minor: number
  currency: Currency
}

type AllocationRow = {
  txn_id: string
  currency: Currency
  person: 'C' | 'D'
  share_minor: number
}

type TransactionResult = {
  id: string
  date: string
  kind: TransactionRow['kind']
  description: string
  fxRate: string | null
  fxSource: string | null
  instanceId: string | null
  reversesId: string | null
  reversedById: string | null
  /** As it is today (`beforeOpeningNow`). */
  beforeOpening: BeforeOpening | null
  /** Set when the entry was written as forgotten, whatever it is today. */
  openingId: string | null
  finalized: boolean
  createdBy: string
  createdAt: string
  postings: LedgerPosting[]
  allocations: Allocation[]
}

/** The answer stored with an entry dated on or before the opening. */
type OpeningMark = { beforeOpening?: BeforeOpening; openingId?: string }

export type WriteTransaction = OpeningMark & {
  id: string
  date: string
  kind: TransactionRow['kind']
  description: string
  fxRate?: string
  fxSource?: string
  instanceId?: string
  reversesId?: string
  requestHash: string
  createdBy: string
  createdAt: string
  transaction: LedgerTransaction
  auditAction: string
  auditData: Record<string, string>
}

const routes = new Hono<RouteEnv>()

function validationError(c: Context<RouteEnv>, message: string) {
  return c.json({ error: { code: 'validation_error', message } }, 400)
}

function conflictError(c: Context<RouteEnv>) {
  return c.json(
    { error: { code: 'conflict', message: 'The transaction conflicts with an existing record' } },
    409,
  )
}

/** Messages raised by the opening triggers (migration 0008), by API error code. */
const openingRules = [
  { code: 'opening_exists', raised: 'an opening is already live' },
  { code: 'entries_before_cutoff', raised: 'entries exist on or before the opening date' },
  { code: 'marked_after_cutoff', raised: 'marked entries are later than the opening date' },
  { code: 'before_cutoff', raised: 'date is on or before the opening cutoff' },
  { code: 'not_before_cutoff', raised: 'entry is not earlier than a live opening' },
] as const

export function openingRuleResponse(c: Context<RouteEnv>, error: unknown): Response | null {
  if (!(error instanceof Error)) return null
  const rule = openingRules.find(({ raised }) => error.message.includes(raised))
  return rule ? c.json({ error: { code: rule.code, message: rule.raised } }, 409) : null
}

/** The mark to store for the request, or undefined when it was answered about another opening. */
async function openingMark(
  db: D1Database,
  { beforeOpening, openingId }: CreateTransactionRequest,
): Promise<OpeningMark | undefined> {
  if (beforeOpening === undefined) return {}
  if (openingId === undefined) return { beforeOpening }
  // The trigger refuses it too; an unknown ID would fail before, on its foreign key.
  return openingId === (await readLiveOpeningId(db)) ? { beforeOpening, openingId } : undefined
}

/** The mark an entry was written with, for its reversal. */
function storedMark({ beforeOpening, openingId }: TransactionResult): OpeningMark {
  if (openingId !== null) return { beforeOpening: 'forgotten', openingId }
  return beforeOpening === null ? {} : { beforeOpening }
}

function notBeforeCutoff(c: Context<RouteEnv>) {
  return c.json(
    { error: { code: 'not_before_cutoff', message: 'entry is not earlier than a live opening' } },
    409,
  )
}

function issueMessage(
  issues: readonly { path: readonly PropertyKey[]; message: string }[],
): string {
  return issues
    .map((issue) => `${issue.path.map(String).join('.') || 'request'}: ${issue.message}`)
    .join('; ')
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(',')}]`
  }
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>
    const entries = Object.keys(record)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`)
    return `{${entries.join(',')}}`
  }
  const serialized = JSON.stringify(value)
  if (serialized === undefined) throw new Error('Request payload cannot be serialized')
  return serialized
}

export async function hashPayload(value: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(canonicalJson(value))
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export const commonForeignMessage = 'Money outside pesos must belong to one person'

export async function loadLedgerAccounts(
  db: D1Database,
  includeArchived = false,
): Promise<Map<string, CodedAccount>> {
  const query = `SELECT id, code, kind, owner, currency FROM account${includeArchived ? '' : ' WHERE archived = 0'}`
  const result = await db.prepare(query).all<LedgerAccountRow>()
  const accounts = new Map<string, CodedAccount>()

  for (const row of result.results) {
    if (row.kind === 'asset') {
      if (!row.owner) throw new Error(`Asset account ${row.id} has no owner`)
      accounts.set(row.id, {
        id: row.id,
        code: row.code,
        kind: 'asset',
        owner: row.owner,
        currency: row.currency,
      })
    } else {
      const { id, code, kind, currency } = row
      accounts.set(id, { id, code, kind, currency })
    }
  }

  return accounts
}

function presetKind(preset: PresetTransactionRequest['preset']): TransactionRow['kind'] {
  switch (preset) {
    case 'mine':
    case 'hers':
    case 'shared':
      return 'expense'
    case 'shared-income':
      return 'income'
    case 'pool-to-me':
    case 'pool-to-her':
      return 'transfer'
    case 'settlement':
      return 'settlement'
    case 'usd-half':
    case 'usd-carlos':
    case 'usd-daniela':
    case 'usd-carlos-rest-daniela':
      return 'fx'
  }
}

function toPresetInput(request: PresetTransactionRequest): TransactionPresetInput {
  switch (request.preset) {
    case 'mine':
    case 'hers':
    case 'shared':
      return {
        preset: request.preset,
        amountMinor: request.amountMinor,
        currency: request.currency,
        fundingAccountId: request.fundingAccountId,
        categoryAccountId: request.categoryAccountId,
      }
    case 'pool-to-me':
    case 'pool-to-her':
      return {
        preset: request.preset,
        amountMinor: request.amountMinor,
        currency: request.currency,
        poolAccountId: request.poolAccountId,
        recipientAccountId: request.recipientAccountId,
      }
    case 'shared-income':
      return {
        preset: request.preset,
        amountMinor: request.amountMinor,
        currency: request.currency,
        receivingAccountId: request.receivingAccountId,
        incomeAccountId: request.incomeAccountId,
      }
    case 'settlement':
      return {
        preset: request.preset,
        amountMinor: request.amountMinor,
        currency: request.currency,
        fromAccountId: request.fromAccountId,
        toAccountId: request.toAccountId,
      }
    case 'usd-half':
      return {
        preset: request.preset,
        arsMinor: request.arsMinor,
        usdMinor: request.usdMinor,
        poolArsAccountId: request.poolArsAccountId,
        carlosUsdAccountId: request.carlosUsdAccountId,
        danielaUsdAccountId: request.danielaUsdAccountId,
        fxArsAccountId: request.fxArsAccountId,
        fxUsdAccountId: request.fxUsdAccountId,
      }
    case 'usd-carlos':
      return {
        preset: request.preset,
        arsMinor: request.arsMinor,
        usdMinor: request.usdMinor,
        poolArsAccountId: request.poolArsAccountId,
        carlosUsdAccountId: request.carlosUsdAccountId,
        fxArsAccountId: request.fxArsAccountId,
        fxUsdAccountId: request.fxUsdAccountId,
      }
    case 'usd-daniela':
      return {
        preset: request.preset,
        arsMinor: request.arsMinor,
        usdMinor: request.usdMinor,
        poolArsAccountId: request.poolArsAccountId,
        danielaUsdAccountId: request.danielaUsdAccountId,
        fxArsAccountId: request.fxArsAccountId,
        fxUsdAccountId: request.fxUsdAccountId,
      }
    case 'usd-carlos-rest-daniela':
      return {
        preset: request.preset,
        withdrawnMinor: request.withdrawnMinor,
        arsMinor: request.arsMinor,
        usdMinor: request.usdMinor,
        poolArsAccountId: request.poolArsAccountId,
        danielaArsAccountId: request.danielaArsAccountId,
        carlosUsdAccountId: request.carlosUsdAccountId,
        fxArsAccountId: request.fxArsAccountId,
        fxUsdAccountId: request.fxUsdAccountId,
      }
  }
}

function transactionValues(request: CreateTransactionRequest): {
  kind: TransactionRow['kind']
  transaction: LedgerTransaction
  fxRate?: string
  fxSource?: string
} {
  if ('preset' in request) {
    return {
      kind: presetKind(request.preset),
      transaction: buildPreset(toPresetInput(request)),
      ...(request.fxRate === undefined ? {} : { fxRate: request.fxRate }),
      ...(request.fxSource === undefined ? {} : { fxSource: request.fxSource }),
    }
  }

  return {
    kind: request.kind,
    transaction: { postings: request.postings, allocations: request.allocations },
    ...(request.fxRate === undefined ? {} : { fxRate: request.fxRate }),
    ...(request.fxSource === undefined ? {} : { fxSource: request.fxSource }),
  }
}

export const futureDateMessage = 'The date cannot be after today'

/** For new entries only; `validateTransaction` must have passed. */
function entryProblem(
  request: CreateTransactionRequest,
  transaction: LedgerTransaction,
  accounts: ReadonlyMap<string, CodedAccount>,
): string | undefined {
  if (request.date > todayInBuenosAires()) return futureDateMessage
  return 'preset' in request
    ? presetProblem(toPresetInput(request), request.fxRate, accounts)
    : openingProblem(transaction, accounts)
}

async function readTransactionState(db: D1Database, id: string): Promise<TransactionState | null> {
  return db
    .prepare('SELECT request_hash, finalized FROM txn WHERE id = ?')
    .bind(id)
    .first<TransactionState>()
}

export async function readTransactions(
  db: D1Database,
  where: string,
  bindings: (string | number)[],
): Promise<TransactionResult[]> {
  const [transactions, postings, allocations] = await Promise.all([
    db
      .prepare(
        `SELECT t.id, t.date, t.kind, t.description, t.fx_rate, t.fx_source, t.instance_id,
                t.reverses_id, r.id AS reversed_by_id, t.before_opening, t.opening_id,
                (${liveOpeningSql}) AS live_opening_id, t.finalized, t.created_by, t.created_at
         FROM txn t LEFT JOIN txn r ON r.reverses_id = t.id AND r.finalized = 1
         WHERE ${where}
         ORDER BY t.date DESC, t.created_at DESC, t.id DESC`,
      )
      .bind(...bindings)
      .all<TransactionRow>(),
    db
      .prepare(
        `SELECT p.txn_id, p.account_id, p.amount_minor, p.currency
         FROM posting p JOIN txn t ON t.id = p.txn_id
         WHERE ${where}
         ORDER BY t.date DESC, t.created_at DESC, t.id DESC, p.rowid`,
      )
      .bind(...bindings)
      .all<PostingRow>(),
    db
      .prepare(
        `SELECT a.txn_id, a.currency, a.person, a.share_minor
         FROM allocation a JOIN txn t ON t.id = a.txn_id
         WHERE ${where}
         ORDER BY t.date DESC, t.created_at DESC, t.id DESC, a.currency, a.person`,
      )
      .bind(...bindings)
      .all<AllocationRow>(),
  ])

  const postingsByTransaction = new Map<string, LedgerPosting[]>()
  for (const row of postings.results) {
    const items = postingsByTransaction.get(row.txn_id) ?? []
    items.push({
      accountId: row.account_id,
      amountMinor: row.amount_minor,
      currency: row.currency,
    })
    postingsByTransaction.set(row.txn_id, items)
  }

  const allocationsByTransaction = new Map<string, Allocation[]>()
  for (const row of allocations.results) {
    const items = allocationsByTransaction.get(row.txn_id) ?? []
    items.push({ currency: row.currency, person: row.person, shareMinor: row.share_minor })
    allocationsByTransaction.set(row.txn_id, items)
  }

  return transactions.results.map((row) => ({
    id: row.id,
    date: row.date,
    kind: row.kind,
    description: row.description,
    fxRate: row.fx_rate,
    fxSource: row.fx_source,
    instanceId: row.instance_id,
    reversesId: row.reverses_id,
    reversedById: row.reversed_by_id,
    beforeOpening: beforeOpeningNow(
      { beforeOpening: row.before_opening, openingId: row.opening_id },
      row.live_opening_id,
    ),
    openingId: row.opening_id,
    finalized: row.finalized === 1,
    createdBy: row.created_by,
    createdAt: row.created_at,
    postings: postingsByTransaction.get(row.id) ?? [],
    allocations: allocationsByTransaction.get(row.id) ?? [],
  }))
}

export async function readTransaction(
  db: D1Database,
  id: string,
): Promise<TransactionResult | null> {
  const transactions = await readTransactions(db, 't.id = ? AND t.finalized = 1', [id])
  return transactions[0] ?? null
}

/** One stored entry as the signed-in member may receive it. */
async function visible(c: Context<RouteEnv>, transaction: TransactionResult) {
  const [result] = await visibleTransactions(c.env.DB, c.get('member').person, [transaction])
  return result
}

async function existingResponse(
  c: Context<RouteEnv>,
  id: string,
  requestHash: string,
): Promise<Response | null> {
  const state = await readTransactionState(c.env.DB, id)
  if (!state) return null
  if (state.request_hash !== requestHash || state.finalized !== 1) return conflictError(c)

  const transaction = await readTransaction(c.env.DB, id)
  if (!transaction) throw new Error(`Finalized transaction ${id} could not be read`)
  return c.json(await visible(c, transaction), 200)
}

export function transactionWriteStatements(
  db: D1Database,
  input: WriteTransaction,
): D1PreparedStatement[] {
  return [
    db
      .prepare(
        `INSERT INTO txn (id, date, kind, description, fx_rate, fx_source, instance_id,
                          reverses_id, request_hash, before_opening, opening_id, finalized,
                          created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      )
      .bind(
        input.id,
        input.date,
        input.kind,
        input.description,
        input.fxRate ?? null,
        input.fxSource ?? null,
        input.instanceId ?? null,
        input.reversesId ?? null,
        input.requestHash,
        input.beforeOpening ?? null,
        input.openingId ?? null,
        input.createdBy,
        input.createdAt,
      ),
    ...input.transaction.postings.map((posting) =>
      db
        .prepare(
          'INSERT INTO posting (txn_id, account_id, amount_minor, currency) VALUES (?, ?, ?, ?)',
        )
        .bind(input.id, posting.accountId, posting.amountMinor, posting.currency),
    ),
    ...input.transaction.allocations.map((allocation) =>
      db
        .prepare(
          'INSERT INTO allocation (txn_id, currency, person, share_minor) VALUES (?, ?, ?, ?)',
        )
        .bind(input.id, allocation.currency, allocation.person, allocation.shareMinor),
    ),
    db.prepare('UPDATE txn SET finalized = 1 WHERE id = ?').bind(input.id),
    db
      .prepare(
        `INSERT INTO audit_log (id, at, actor_email, action, entity, entity_id, data)
         VALUES (?, ?, ?, ?, 'transaction', ?, ?)`,
      )
      .bind(
        crypto.randomUUID(),
        input.createdAt,
        input.createdBy,
        input.auditAction,
        input.id,
        JSON.stringify(input.auditData),
      ),
  ]
}

export async function writeTransaction(
  db: D1Database,
  input: WriteTransaction,
  extraStatements: D1PreparedStatement[] = [],
): Promise<void> {
  const statements = transactionWriteStatements(db, input)
  const audit = statements.pop()
  if (!audit) throw new Error('Transaction write is missing its audit statement')
  await db.batch([...statements, ...extraStatements, audit])
}

routes.get('/api/accounts', async (c) => {
  const result = await c.env.DB.prepare(
    `SELECT a.id, a.code, a.kind, a.owner, a.currency, a.archived,
            c.name AS categoryName, c.group_id AS categoryGroup, c.icon AS categoryIcon,
            c.used_by AS categoryUsedBy, g.name AS categoryGroupName, g.rowid AS categoryGroupOrder,
            c.turns AS categoryTurns, i.name AS conceptName, i.icon AS conceptIcon
     FROM account a
     LEFT JOIN category c ON c.id = a.category_id
     LEFT JOIN category_group g ON g.id = c.group_id
     LEFT JOIN income_concept i ON i.id = a.income_concept_id
     ORDER BY a.code`,
  ).all<
    AccountRow & {
      categoryName: string | null
      categoryGroup: string | null
      categoryGroupName: string | null
      categoryGroupOrder: number | null
      categoryUsedBy: string | null
      categoryIcon: string | null
      categoryTurns: number | null
      conceptName: string | null
      conceptIcon: string | null
    }
  >()

  return c.json(
    result.results.map((row) => ({
      id: row.id,
      code: row.code,
      kind: row.kind,
      owner: row.owner,
      currency: row.currency,
      archived: row.archived === 1,
      ...(row.categoryName === null
        ? {}
        : {
            category: {
              name: row.categoryName,
              group: row.categoryGroup,
              groupName: row.categoryGroupName,
              groupOrder: row.categoryGroupOrder,
              usedBy: row.categoryUsedBy,
              icon: row.categoryIcon,
              turns: row.categoryTurns === 1,
            },
          }),
      ...(row.conceptName === null
        ? {}
        : { concept: { name: row.conceptName, icon: row.conceptIcon } }),
    })),
  )
})

function reversalWrite(
  original: TransactionResult,
  reversal: Pick<WriteTransaction, 'id' | 'date' | 'requestHash' | 'createdBy' | 'createdAt'> & {
    auditData?: Record<string, string>
  },
): WriteTransaction {
  return {
    id: reversal.id,
    date: reversal.date,
    kind: 'reversal',
    description: `Reversal of ${original.id}`,
    ...(original.fxRate === null ? {} : { fxRate: original.fxRate }),
    ...(original.fxSource === null ? {} : { fxSource: original.fxSource }),
    ...(original.instanceId === null ? {} : { instanceId: original.instanceId }),
    reversesId: original.id,
    ...storedMark(original),
    requestHash: reversal.requestHash,
    createdBy: reversal.createdBy,
    createdAt: reversal.createdAt,
    transaction: reverseTransaction({
      postings: original.postings,
      allocations: original.allocations,
    }),
    auditAction: 'transaction.reversed',
    auditData: { originalId: original.id, date: reversal.date, ...reversal.auditData },
  }
}

async function isOpening(db: D1Database, id: string): Promise<boolean> {
  const row = await db.prepare("SELECT 1 FROM txn WHERE id = ? AND kind = 'opening'").bind(id)
  return (await row.first()) !== null
}

async function findReversal(db: D1Database, originalId: string) {
  return db.prepare('SELECT id FROM txn WHERE reverses_id = ?').bind(originalId).first()
}

async function replacementResponse(
  c: Context<RouteEnv>,
  reversalId: string,
  transactionId: string,
  requestHash: string,
  status: 200 | 201,
): Promise<Response | null> {
  const states = await Promise.all(
    [reversalId, transactionId].map((id) => readTransactionState(c.env.DB, id)),
  )
  if (states.every((state) => !state)) return null
  if (states.some((state) => state?.request_hash !== requestHash || state.finalized !== 1)) {
    return conflictError(c)
  }

  const [reversal, transaction] = await Promise.all(
    [reversalId, transactionId].map((id) => readTransaction(c.env.DB, id)),
  )
  if (!reversal || !transaction) throw new Error(`Replacement ${transactionId} could not be read`)
  return c.json(
    { reversal: await visible(c, reversal), transaction: await visible(c, transaction) },
    status,
  )
}

routes.post('/api/transactions', async (c) => {
  let body: unknown
  try {
    body = await c.req.json()
  } catch (error) {
    if (error instanceof SyntaxError) return validationError(c, 'Body must be valid JSON')
    throw error
  }

  const parsed = createTransactionRequestSchema.safeParse(body)
  if (!parsed.success) return validationError(c, issueMessage(parsed.error.issues))
  const request = parsed.data
  const requestHash = await hashPayload(request)
  const replay = await existingResponse(c, request.id, requestHash)
  if (replay) return replay

  const { kind, transaction, fxRate, fxSource } = transactionValues(request)
  const accounts = await loadLedgerAccounts(c.env.DB)
  try {
    validateTransaction(transaction, accounts)
  } catch (error) {
    if (error instanceof Error) return validationError(c, error.message)
    throw error
  }

  if (usesCommonForeignMoney(transaction, accounts)) {
    return validationError(c, commonForeignMessage)
  }
  const problem = entryProblem(request, transaction, accounts)
  if (problem) return validationError(c, problem)

  const mark = await openingMark(c.env.DB, request)
  if (!mark) return notBeforeCutoff(c)

  const createdBy = c.get('member').email
  const createdAt = new Date().toISOString()
  try {
    await writeTransaction(c.env.DB, {
      id: request.id,
      date: request.date,
      kind,
      description: request.description,
      ...(fxRate === undefined ? {} : { fxRate }),
      ...(fxSource === undefined ? {} : { fxSource }),
      ...mark,
      requestHash,
      createdBy,
      createdAt,
      transaction,
      auditAction: 'transaction.created',
      auditData: { date: request.date, kind, ...mark },
    })
  } catch (error) {
    const racedReplay = await existingResponse(c, request.id, requestHash)
    if (racedReplay) return racedReplay
    const refused = openingRuleResponse(c, error)
    if (refused) return refused
    throw error
  }

  const result = await readTransaction(c.env.DB, request.id)
  if (!result) throw new Error(`Created transaction ${request.id} could not be read`)
  return c.json(await visible(c, result), 201)
})

routes.get('/api/transactions', async (c) => {
  const parsed = transactionListQuerySchema.safeParse({
    from: c.req.query('from'),
    to: c.req.query('to'),
    account: c.req.query('account'),
  })
  if (!parsed.success) return validationError(c, issueMessage(parsed.error.issues))

  const where = ['t.finalized = 1']
  const bindings: (string | number)[] = []
  if (parsed.data.from) {
    where.push('t.date >= ?')
    bindings.push(parsed.data.from)
  }
  if (parsed.data.to) {
    where.push('t.date <= ?')
    bindings.push(parsed.data.to)
  }
  if (parsed.data.account) {
    where.push(
      'EXISTS (SELECT 1 FROM posting filter_posting WHERE filter_posting.txn_id = t.id AND filter_posting.account_id = ?)',
    )
    bindings.push(parsed.data.account)
  }

  const transactions = await readTransactions(c.env.DB, where.join(' AND '), bindings)
  return c.json(await visibleTransactions(c.env.DB, c.get('member').person, transactions))
})

routes.post('/api/transactions/:id/reverse', async (c) => {
  let body: unknown
  try {
    body = await c.req.json()
  } catch (error) {
    if (error instanceof SyntaxError) return validationError(c, 'Body must be valid JSON')
    throw error
  }

  const parsed = reversalRequestSchema.safeParse(body)
  if (!parsed.success) return validationError(c, issueMessage(parsed.error.issues))
  const originalId = c.req.param('id')
  const request = parsed.data
  const requestHash = await hashPayload({ originalId, request })
  const replay = await existingResponse(c, request.id, requestHash)
  if (replay) return replay

  const original = await readTransaction(c.env.DB, originalId)
  if (!original) {
    return c.json({ error: { code: 'not_found', message: 'Transaction not found' } }, 404)
  }

  if (await findReversal(c.env.DB, originalId)) return conflictError(c)
  // A void keeps the date of its entry, even one written before later dates were refused.
  if (request.date > todayInBuenosAires() && request.date !== original.date) {
    return validationError(c, futureDateMessage)
  }
  // It would count again without being a live opening.
  if (original.reversesId !== null && (await isOpening(c.env.DB, original.reversesId))) {
    return conflictError(c)
  }
  // Entering it again would lose the balances she cannot see; she corrects it instead.
  if (original.kind === 'opening' && c.get('member').person === 'D') {
    const message = 'only Carlos can void the opening balances; correct them instead'
    return c.json({ error: { code: 'opening_void_carlos_only', message } }, 403)
  }

  const write = reversalWrite(original, {
    id: request.id,
    date: request.date,
    requestHash,
    createdBy: c.get('member').email,
    createdAt: new Date().toISOString(),
  })
  const accounts = await loadLedgerAccounts(c.env.DB, true)
  try {
    validateTransaction(write.transaction, accounts)
  } catch (error) {
    if (error instanceof Error) return validationError(c, error.message)
    throw error
  }

  try {
    await writeTransaction(c.env.DB, write, [
      c.env.DB.prepare("DELETE FROM obligation_resolution WHERE txn_id = ? AND kind = 'paid'").bind(
        original.id,
      ),
    ])
  } catch (error) {
    const racedReplay = await existingResponse(c, request.id, requestHash)
    if (racedReplay) return racedReplay
    if (await findReversal(c.env.DB, originalId)) return conflictError(c)
    throw error
  }

  const result = await readTransaction(c.env.DB, request.id)
  if (!result) throw new Error(`Reversal ${request.id} could not be read`)
  return c.json(await visible(c, result), 201)
})

routes.post('/api/transactions/:id/replace', async (c) => {
  let body: unknown
  try {
    body = await c.req.json()
  } catch (error) {
    if (error instanceof SyntaxError) return validationError(c, 'Body must be valid JSON')
    throw error
  }

  const parsed = replaceTransactionRequestSchema.safeParse(body)
  if (!parsed.success) return validationError(c, issueMessage(parsed.error.issues))
  const originalId = c.req.param('id')
  const { reversalId, transaction: request } = parsed.data
  const requestHash = await hashPayload({ originalId, request: parsed.data })
  const replay = await replacementResponse(c, reversalId, request.id, requestHash, 200)
  if (replay) return replay

  const original = await readTransaction(c.env.DB, originalId)
  if (!original) {
    return c.json({ error: { code: 'not_found', message: 'Transaction not found' } }, 404)
  }
  // Reversals and obligation payments are undone, not edited.
  if (original.kind === 'reversal' || original.instanceId !== null) return conflictError(c)
  if (await findReversal(c.env.DB, originalId)) return conflictError(c)
  // Without the mark it would start to count; with it there is no opening to mark it against.
  if (original.beforeOpening !== null && (await readLiveOpeningId(c.env.DB)) === null) {
    const message = 'load the opening balances before editing an earlier entry'
    return c.json({ error: { code: 'opening_missing', message } }, 409)
  }

  const createdBy = c.get('member').email
  const createdAt = new Date().toISOString()
  const reversal = reversalWrite(original, {
    id: reversalId,
    date: original.date,
    requestHash,
    createdBy,
    createdAt,
    auditData: { replacedById: request.id },
  })
  const { kind, transaction: sent, fxRate, fxSource } = transactionValues(request)
  const replacesOpening = original.kind === 'opening'
  if (replacesOpening !== (kind === 'opening')) return conflictError(c)
  // A corrected opening keeps the figures of accounts that were archived since.
  const accounts = await loadLedgerAccounts(c.env.DB, replacesOpening)
  let transaction = sent
  if (replacesOpening && c.get('member').person === 'D') {
    // Read outside the `try`: a database failure is not a bad request.
    const entries = await readTransactions(c.env.DB, 't.finalized = 1', [])
    let kept
    try {
      validateTransaction(sent, accounts)
      kept = await keepHiddenBalances(c.env.DB, entries, sent, accounts)
    } catch (error) {
      if (error instanceof Error) return validationError(c, error.message)
      throw error
    }
    if (kept === 'states_hidden') {
      return validationError(c, 'The accounts of Carlos cannot be stated by someone else')
    }
    if (kept === 'hidden_below_zero') {
      const message = 'only Carlos can correct the opening balances now'
      return c.json({ error: { code: 'opening_needs_carlos', message } }, 409)
    }
    transaction = kept
  }
  if (usesCommonForeignMoney(transaction, accounts)) {
    return validationError(c, commonForeignMessage)
  }
  try {
    validateTransaction(reversal.transaction, await loadLedgerAccounts(c.env.DB, true))
    validateTransaction(transaction, accounts)
    validateTransaction(sent, accounts)
  } catch (error) {
    if (error instanceof Error) return validationError(c, error.message)
    throw error
  }
  // What was sent: for an opening by Daniela the server adds balances to it afterwards.
  const problem = entryProblem(request, sent, accounts)
  if (problem) return validationError(c, problem)

  const mark = await openingMark(c.env.DB, request)
  if (!mark) return notBeforeCutoff(c)

  try {
    await c.env.DB.batch([
      ...transactionWriteStatements(c.env.DB, reversal),
      ...transactionWriteStatements(c.env.DB, {
        id: request.id,
        date: request.date,
        kind,
        description: request.description,
        ...(fxRate === undefined ? {} : { fxRate }),
        ...(fxSource === undefined ? {} : { fxSource }),
        ...mark,
        requestHash,
        createdBy,
        createdAt,
        transaction,
        auditAction: 'transaction.created',
        auditData: { date: request.date, kind, replacesId: originalId, ...mark },
      }),
    ])
  } catch (error) {
    const racedReplay = await replacementResponse(c, reversalId, request.id, requestHash, 200)
    if (racedReplay) return racedReplay
    if (await findReversal(c.env.DB, originalId)) return conflictError(c)
    const refused = openingRuleResponse(c, error)
    if (refused) return refused
    throw error
  }

  const result = await replacementResponse(c, reversalId, request.id, requestHash, 201)
  if (!result) throw new Error(`Replacement ${request.id} could not be read`)
  return result
})

export { routes as transactionRoutes }
