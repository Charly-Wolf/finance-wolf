import { env } from 'cloudflare:workers'
import { bankCheckListSchema, bankCheckSchema, todayInBuenosAires } from '@finance-wolf/shared'
import { beforeAll, describe, expect, it } from 'vitest'
import { app } from './app'

const carlosEmail = 'carlos@example.test'
const danielaEmail = 'daniela@example.test'
const members = JSON.stringify({ [carlosEmail]: 'C', [danielaEmail]: 'D' })
const as = (email: string) => ({
  ...env,
  ENVIRONMENT: 'development',
  DEV_AUTH_EMAIL: email,
  MEMBERS: members,
})
const today = todayInBuenosAires()

async function accountId(code: string): Promise<string> {
  const row = await env.DB.prepare('SELECT id FROM account WHERE code = ?')
    .bind(code)
    .first<{ id: string }>()
  if (!row) throw new Error(`Missing seeded account ${code}`)
  return row.id
}

function post(path: string, body: unknown, email = carlosEmail) {
  return app.request(
    path,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    as(email),
  )
}

async function check(code: string, bankMinor: number, email = carlosEmail) {
  const body = { id: crypto.randomUUID(), accountId: await accountId(code), bankMinor }
  return { body, response: await post('/api/bank-checks', body, email) }
}

async function listed(code: string, email = carlosEmail) {
  const response = await app.request('/api/bank-checks', {}, as(email))
  expect(response.status).toBe(200)
  const id = await accountId(code)
  return bankCheckListSchema.parse(await response.json()).find((row) => row.accountId === id)
}

async function count(sql: string): Promise<number> {
  return (await env.DB.prepare(sql).first<{ n: number }>())?.n ?? 0
}

beforeAll(async () => {
  const response = await post('/api/transactions', {
    id: crypto.randomUUID(),
    date: today,
    description: 'Interest',
    preset: 'shared-income',
    amountMinor: 1_001,
    currency: 'ARS',
    receivingAccountId: await accountId('P:BancoNacion:ARS'),
    incomeAccountId: await accountId('P:BankInterest'),
  })
  expect(response.status).toBe(201)
})

describe('bank checks', () => {
  it('lists nothing before the first check', async () => {
    expect(await listed('D:BancoNacion:USD:Daniela')).toBeUndefined()
  })

  it('stores what the app said that day and changes no balance', async () => {
    const entries = await count('SELECT count(*) AS n FROM txn')
    const { body, response } = await check('P:BancoNacion:ARS', 1_001)

    expect(response.status).toBe(201)
    const stored = bankCheckSchema.parse(await response.json())
    expect(stored).toEqual({ ...body, date: today, appMinor: 1_001 })
    expect(await count('SELECT count(*) AS n FROM txn')).toBe(entries)
    expect(await listed('P:BancoNacion:ARS')).toEqual({
      ...stored,
      matchedOn: today,
      part: 'P',
    })
  })

  it('keeps the last match when a later check differs', async () => {
    await env.DB.prepare(
      `INSERT INTO bank_check (id, account_id, date, bank_minor, app_minor, created_by, created_at)
       VALUES (?, ?, '2026-11-20', 5, 5, ?, '2026-11-20T12:00:00.000Z')`,
    )
      .bind(crypto.randomUUID(), await accountId('C:BancoNacion:USD:Carlos'), carlosEmail)
      .run()
    const { response } = await check('C:BancoNacion:USD:Carlos', 7)
    expect(response.status).toBe(201)

    expect(await listed('C:BancoNacion:USD:Carlos')).toMatchObject({
      date: today,
      bankMinor: 7,
      appMinor: 0,
      matchedOn: '2026-11-20',
      part: 'C',
    })
  })

  it('lets either of them check any of the three accounts', async () => {
    const { response } = await check('C:BancoNacion:USD:Carlos', 0, danielaEmail)
    expect(response.status).toBe(201)
    expect(await listed('C:BancoNacion:USD:Carlos', danielaEmail)).toMatchObject({ bankMinor: 0 })
  })

  it('keeps the checks of the accounts of Carlos to Carlos', async () => {
    const { body, response } = await check('C:Galicia:ARS', 12)
    expect(response.status).toBe(201)
    expect(await listed('C:Galicia:ARS')).toMatchObject({ bankMinor: 12, part: null })
    expect(await listed('C:Galicia:ARS', danielaEmail)).toBeUndefined()
    expect((await post('/api/bank-checks', body, danielaEmail)).status).toBe(400)
  })

  it.each(['C:Galicia:ARS', 'C:MercadoPago:USD', 'P:BancoNacion:USD:Shared', 'P:Pension'])(
    'refuses %s to Daniela without saying its balance',
    async (code) => {
      const { response } = await check(code, 0, danielaEmail)
      expect(response.status).toBe(400)
      expect(JSON.stringify(await response.json())).not.toContain('Minor')
    },
  )

  it('refuses an unknown account and an invalid body', async () => {
    const id = crypto.randomUUID()
    const unknown = { id, accountId: crypto.randomUUID(), bankMinor: 0 }
    expect((await post('/api/bank-checks', unknown)).status).toBe(400)
    expect((await post('/api/bank-checks', { id })).status).toBe(400)
  })

  it('answers a retry with the stored check and refuses its ID for another one', async () => {
    const { body } = await check('D:BancoNacion:USD:Daniela', 30)
    const retry = await post('/api/bank-checks', body)
    expect(retry.status).toBe(200)
    expect(await retry.json()).toMatchObject(body)
    expect((await post('/api/bank-checks', { ...body, bankMinor: 31 })).status).toBe(409)

    const where = `WHERE entity_id = '${body.id}'`
    expect(await count(`SELECT count(*) AS n FROM audit_log ${where}`)).toBe(1)
  })

  it('audits the check without its figures', async () => {
    const { body } = await check('P:BancoNacion:ARS', 777)
    const row = await env.DB.prepare(
      'SELECT actor_email, action, entity, data FROM audit_log WHERE entity_id = ?',
    )
      .bind(body.id)
      .first()
    expect(row).toEqual({
      actor_email: carlosEmail,
      action: 'bank_check.created',
      entity: 'bank_check',
      data: JSON.stringify({ accountId: body.accountId, date: today }),
    })
  })
})

describe('bank check migration', () => {
  it('is append-only', async () => {
    await check('P:BancoNacion:ARS', 1)
    await expect(env.DB.prepare('UPDATE bank_check SET bank_minor = 2').run()).rejects.toThrow(
      'append-only',
    )
    await expect(env.DB.prepare('DELETE FROM bank_check').run()).rejects.toThrow('append-only')
  })
})
