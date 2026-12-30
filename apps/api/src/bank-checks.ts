import {
  bankCheckPart,
  createBankCheckSchema,
  isBankCheckAccount,
  todayInBuenosAires,
  type BankCheck,
  type AccountOwner,
  type LastBankCheck,
} from '@finance-wolf/shared'
import { Hono, type Context } from 'hono'
import type { AuthBindings, AuthVariables } from './auth'
import { loadBalances } from './balances'

type RouteEnv = { Bindings: Env & AuthBindings; Variables: AuthVariables }

const columns = `b.id, b.account_id AS accountId, b.date, b.bank_minor AS bankMinor,
  b.app_minor AS appMinor`

type AccountRow = { code: string; owner: AccountOwner | null }

export const bankCheckRoutes = new Hono<RouteEnv>()

const fail = (c: Context<RouteEnv>, status: 400 | 409, code: string, message: string) =>
  c.json({ error: { code, message } }, status)

/** The answer to a request whose ID is already stored, or null. */
async function replay(
  c: Context<RouteEnv>,
  request: Pick<BankCheck, 'id' | 'accountId' | 'bankMinor'>,
): Promise<Response | null> {
  const stored = await c.env.DB.prepare(`SELECT ${columns} FROM bank_check b WHERE b.id = ?`)
    .bind(request.id)
    .first<BankCheck>()
  if (!stored) return null
  const same = stored.accountId === request.accountId && stored.bankMinor === request.bankMinor
  return same ? c.json(stored, 200) : fail(c, 409, 'conflict', 'The ID is already in use')
}

bankCheckRoutes.get('/api/bank-checks', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT ${columns}, a.code, a.owner,
            (SELECT MAX(m.date) FROM bank_check m
             WHERE m.account_id = b.account_id AND m.bank_minor = m.app_minor) AS matchedOn
     FROM bank_check b JOIN account a ON a.id = b.account_id
     WHERE b.rowid = (SELECT l.rowid FROM bank_check l WHERE l.account_id = b.account_id
                      ORDER BY l.created_at DESC, l.rowid DESC LIMIT 1)`,
  ).all<Omit<LastBankCheck, 'part'> & AccountRow>()
  const viewer = c.get('member').person
  return c.json(
    results
      .filter((row) => isBankCheckAccount(row, viewer))
      .map(({ code, owner, ...check }): LastBankCheck => {
        return { ...check, part: bankCheckPart({ code, owner }) }
      }),
  )
})

bankCheckRoutes.post('/api/bank-checks', async (c) => {
  const parsed = createBankCheckSchema.safeParse(await c.req.json().catch(() => undefined))
  if (!parsed.success) return fail(c, 400, 'validation_error', 'Invalid bank check')
  const { id, accountId, bankMinor } = parsed.data
  // Before anything else: an account the viewer cannot see answers like one that does not exist.
  const account = await c.env.DB.prepare('SELECT code, owner FROM account WHERE id = ?')
    .bind(accountId)
    .first<AccountRow>()
  if (!account || !isBankCheckAccount(account, c.get('member').person)) {
    return fail(c, 400, 'validation_error', 'This account is not checked against the bank')
  }
  const existing = await replay(c, parsed.data)
  if (existing) return existing

  const { accounts } = await loadBalances(c.env.DB)
  const appMinor = accounts.find((candidate) => candidate.id === accountId)?.minor
  if (typeof appMinor !== 'number') throw new Error(`Account ${accountId} has no balance`)

  const date = todayInBuenosAires()
  const createdBy = c.get('member').email
  const createdAt = new Date().toISOString()
  const check: BankCheck = { id, accountId, date, bankMinor, appMinor }
  try {
    await c.env.DB.batch([
      c.env.DB.prepare(
        `INSERT INTO bank_check (id, account_id, date, bank_minor, app_minor, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).bind(id, accountId, date, bankMinor, appMinor, createdBy, createdAt),
      c.env.DB.prepare(
        `INSERT INTO audit_log (id, at, actor_email, action, entity, entity_id, data)
         VALUES (?, ?, ?, 'bank_check.created', 'bank_check', ?, ?)`,
      ).bind(crypto.randomUUID(), createdAt, createdBy, id, JSON.stringify({ accountId, date })),
    ])
  } catch (error) {
    const raced = await replay(c, parsed.data)
    if (raced) return raced
    throw error
  }
  return c.json(check, 201)
})
