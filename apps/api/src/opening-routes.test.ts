import { env } from 'cloudflare:workers'
import { buildOpening, type BalancesResponse, type Currency } from '@finance-wolf/shared'
import { afterEach, describe, expect, it } from 'vitest'
import { app } from './app'
import { loadLedgerAccounts } from './transactions'

const actorEmail = 'carlos@example.test'
const testBindings = {
  ...env,
  ENVIRONMENT: 'development',
  DEV_AUTH_EMAIL: actorEmail,
  MEMBERS: JSON.stringify({ [actorEmail]: 'C' }),
}
const cutoff = '2026-06-30'

async function accountId(code: string): Promise<string> {
  const row = await env.DB.prepare('SELECT id FROM account WHERE code = ?')
    .bind(code)
    .first<{ id: string }>()
  if (!row) throw new Error(`Missing seeded account ${code}`)
  return row.id
}

const post = (path: string, body: unknown) =>
  app.request(
    path,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    testBindings,
  )

async function openingBody(date = cutoff) {
  const opening = buildOpening(
    {
      balances: [
        { accountId: await accountId('C:Galicia:ARS'), amountMinor: 1_000 },
        { accountId: await accountId('P:BancoNacion:ARS'), amountMinor: 501 },
      ],
      iou: { ARS: 300, USD: -20 },
      equityAccountIds: {
        ARS: await accountId('Equity:Opening:ARS'),
        USD: await accountId('Equity:Opening:USD'),
      },
    },
    await loadLedgerAccounts(env.DB),
  )
  return {
    id: crypto.randomUUID(),
    date,
    kind: 'opening',
    description: 'Opening balances',
    ...opening,
  }
}

async function expenseBody(date: string) {
  return {
    id: crypto.randomUUID(),
    date,
    description: 'Groceries',
    preset: 'shared',
    amountMinor: 100,
    currency: 'ARS',
    fundingAccountId: await accountId('C:Galicia:ARS'),
    categoryAccountId: await accountId('P:Sierra:ARBA'),
  }
}

async function errorCode(response: Response): Promise<[number, string]> {
  const body = (await response.json()) as { error: { code: string } }
  return [response.status, body.error.code]
}

const voidEntry = (id: string, date = cutoff) =>
  post(`/api/transactions/${id}/reverse`, { id: crypto.randomUUID(), date })

async function created<T extends { id: string }>(body: T): Promise<T> {
  expect((await post('/api/transactions', body)).status).toBe(201)
  return body
}

async function balances(): Promise<BalancesResponse> {
  const response = await app.request('/api/balances', {}, testBindings)
  return (await response.json()) as BalancesResponse
}

const minorOf = (rows: { currency: Currency; minor: number }[], currency: Currency) =>
  rows.find((row) => row.currency === currency)?.minor

// The ledger is append-only, so each test voids what it left live.
afterEach(async () => {
  const live = await env.DB.prepare(
    `SELECT id, date FROM txn t WHERE kind <> 'reversal' AND finalized = 1
       AND NOT EXISTS (SELECT 1 FROM txn r WHERE r.reverses_id = t.id)`,
  ).all<{ id: string; date: string }>()
  for (const { id, date } of live.results) await voidEntry(id, date)
})

describe('opening balances through the API', () => {
  it('drops the provisional flag while an opening is live', async () => {
    expect((await balances()).provisional).toBe(true)

    const opening = await created(await openingBody())
    expect((await balances()).provisional).toBe(false)

    expect((await voidEntry(opening.id)).status).toBe(201)
    expect((await balances()).provisional).toBe(true)
  })

  it('sets account balances, pool and IOU', async () => {
    await created(await openingBody())

    const result = await balances()
    expect(minorOf(result.iou, 'ARS')).toBe(300)
    expect(minorOf(result.iou, 'USD')).toBe(-20)
    expect(minorOf(result.pool, 'ARS')).toBe(501)
    expect(result.accounts.find(({ code }) => code === 'C:Galicia:ARS')?.minor).toBe(1_000)
  })

  it('replays the same opening and conflicts on a changed payload', async () => {
    const body = await created(await openingBody())

    expect((await post('/api/transactions', body)).status).toBe(200)
    expect(
      await errorCode(await post('/api/transactions', { ...body, description: 'Changed' })),
    ).toEqual([409, 'conflict'])
  })

  it('refuses a second opening and accepts it after a void', async () => {
    const first = await created(await openingBody())

    expect(await errorCode(await post('/api/transactions', await openingBody()))).toEqual([
      409,
      'opening_exists',
    ])
    expect((await voidEntry(first.id)).status).toBe(201)
    await created(await openingBody())
    expect(minorOf((await balances()).iou, 'ARS')).toBe(300)
  })

  it('refuses an opening over earlier entries', async () => {
    await created(await expenseBody(cutoff))
    const body = await openingBody()

    expect(await errorCode(await post('/api/transactions', body))).toEqual([
      409,
      'entries_before_cutoff',
    ])
  })

  it('refuses a new or corrected entry on or before the cutoff', async () => {
    await created(await openingBody())

    expect(await errorCode(await post('/api/transactions', await expenseBody(cutoff)))).toEqual([
      409,
      'before_cutoff',
    ])

    const later = await created(await expenseBody('2026-07-01'))
    const reversalId = crypto.randomUUID()
    const replaced = await post(`/api/transactions/${later.id}/replace`, {
      reversalId,
      transaction: await expenseBody(cutoff),
    })
    expect(await errorCode(replaced)).toEqual([409, 'before_cutoff'])
    expect(
      await env.DB.prepare('SELECT id FROM txn WHERE id = ?').bind(reversalId).first(),
    ).toBeNull()
  })

  it('refuses an income on or before the cutoff', async () => {
    await created(await openingBody())

    const response = await post('/api/transactions', {
      id: crypto.randomUUID(),
      date: cutoff,
      description: 'Rent',
      preset: 'shared-income',
      amountMinor: 100,
      currency: 'ARS',
      receivingAccountId: await accountId('P:BancoNacion:ARS'),
      incomeAccountId: await accountId('P:Pension'),
    })

    expect(await errorCode(response)).toEqual([409, 'before_cutoff'])
  })

  it('refuses a bill payment dated on or before the cutoff', async () => {
    const propertyId = crypto.randomUUID()
    const billerId = crypto.randomUUID()
    const templateId = crypto.randomUUID()
    const instanceId = crypto.randomUUID()
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO property (id, code, name, owner, identifiers)
         VALUES (?, 'opening-property', 'Property', 'P', '{}')`,
      ).bind(propertyId),
      env.DB.prepare(
        "INSERT INTO biller (id, code, name) VALUES (?, 'opening-biller', 'Biller')",
      ).bind(billerId),
      env.DB.prepare(
        `INSERT INTO obligation_template
          (id, property_id, biller_id, kind, label, schedule, allocation_rule,
           expense_account_id, currency)
         VALUES (?, ?, ?, 'payment', 'Water', '{"type":"monthly","dueDay":21}', 'shared', ?, 'ARS')`,
      ).bind(templateId, propertyId, billerId, await accountId('P:Sierra:Water')),
      env.DB.prepare(
        `INSERT INTO obligation_instance (id, template_id, period, due_date, responsible)
         VALUES (?, ?, '2026-06', '2026-06-21', 'C')`,
      ).bind(instanceId, templateId),
    ])
    await created(await openingBody())

    const response = await post(`/api/obligations/${instanceId}/pay`, {
      id: crypto.randomUUID(),
      date: cutoff,
      fundingAccountId: await accountId('C:Galicia:ARS'),
      amounts: [{ kind: 'principal', amountMinor: 100 }],
      allocations: [
        { person: 'C', shareMinor: 50 },
        { person: 'D', shareMinor: 50 },
      ],
    })

    expect(await errorCode(response)).toEqual([409, 'before_cutoff'])
  })
})
