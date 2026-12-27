import { env } from 'cloudflare:workers'
import { describe, expect, it } from 'vitest'
import { app } from './app'

const actorEmail = 'carlos@example.test'
const testBindings = {
  ...env,
  ENVIRONMENT: 'development',
  DEV_AUTH_EMAIL: actorEmail,
  MEMBERS: JSON.stringify({ [actorEmail]: 'C' }),
}

async function accountId(code: string): Promise<string> {
  const row = await env.DB.prepare('SELECT id FROM account WHERE code = ?')
    .bind(code)
    .first<{ id: string }>()
  if (!row) throw new Error(`Missing seeded account ${code}`)
  return row.id
}

async function rawTransaction(
  options: {
    date?: string
    assetCode?: string
    id?: string
  } = {},
) {
  return {
    id: options.id ?? crypto.randomUUID(),
    date: options.date ?? '2026-12-27',
    kind: 'expense',
    description: 'Shared property expense',
    postings: [
      {
        accountId: await accountId('P:Sierra:ARBA'),
        amountMinor: 100,
        currency: 'ARS',
      },
      {
        accountId: await accountId(options.assetCode ?? 'C:Galicia:ARS'),
        amountMinor: -100,
        currency: 'ARS',
      },
    ],
    allocations: [
      { currency: 'ARS', person: 'C', shareMinor: 50 },
      { currency: 'ARS', person: 'D', shareMinor: 50 },
    ],
  }
}

async function createTransaction(body: unknown) {
  return app.request(
    '/api/transactions',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    testBindings,
  )
}

describe('GET /api/accounts', () => {
  it('returns the chart ordered by account code', async () => {
    const response = await app.request('/api/accounts', {}, testBindings)
    expect(response.status).toBe(200)
    const accounts = (await response.json()) as { code: string; archived: boolean }[]

    expect(accounts.map(({ code }) => code)).toEqual([...accounts.map(({ code }) => code)].sort())
    expect(accounts).toContainEqual(
      expect.objectContaining({ code: 'P:BancoNacion:ARS', archived: false }),
    )
  })
})

describe('POST /api/transactions', () => {
  it('creates a validated transaction and records its audit event', async () => {
    const body = await rawTransaction()
    const response = await createTransaction(body)
    expect(response.status).toBe(201)
    const result = (await response.json()) as { id: string; createdBy: string; finalized: boolean }

    expect(result).toMatchObject({
      id: body.id,
      createdBy: actorEmail,
      finalized: true,
    })

    const audit = await env.DB.prepare(
      'SELECT action, actor_email, entity_id FROM audit_log WHERE entity_id = ?',
    )
      .bind(body.id)
      .first()
    expect(audit).toEqual({
      action: 'transaction.created',
      actor_email: actorEmail,
      entity_id: body.id,
    })
    await expect(
      env.DB.prepare('UPDATE audit_log SET action = ? WHERE entity_id = ?')
        .bind('changed', body.id)
        .run(),
    ).rejects.toThrow()
    await expect(
      env.DB.prepare('DELETE FROM audit_log WHERE entity_id = ?').bind(body.id).run(),
    ).rejects.toThrow()
  })

  it('replays the same id and payload but conflicts on a changed payload', async () => {
    const body = await rawTransaction()

    expect((await createTransaction(body)).status).toBe(201)
    expect((await createTransaction(body)).status).toBe(200)
    expect((await createTransaction({ ...body, description: 'Changed description' })).status).toBe(
      409,
    )

    const count = await env.DB.prepare('SELECT COUNT(*) AS count FROM txn WHERE id = ?')
      .bind(body.id)
      .first<{ count: number }>()
    expect(count?.count).toBe(1)
  })

  it('builds and validates a preset transaction', async () => {
    const response = await createTransaction({
      id: crypto.randomUUID(),
      date: '2026-12-27',
      description: 'Shared property expense',
      preset: 'shared',
      amountMinor: 100,
      currency: 'ARS',
      fundingAccountId: await accountId('P:BancoNacion:ARS'),
      categoryAccountId: await accountId('P:Sierra:ARBA'),
    })

    expect(response.status).toBe(201)
    expect(await response.json()).toMatchObject({ kind: 'expense', finalized: true })
  })

  it('rejects invalid transaction dates', async () => {
    const body = await rawTransaction({ date: '2026-02-30' })
    const response = await createTransaction(body)

    expect(response.status).toBe(400)
    expect(await response.json()).toMatchObject({ error: { code: 'validation_error' } })
  })
})

describe('GET /api/transactions', () => {
  it('lists transactions when no filters are provided', async () => {
    const response = await app.request('/api/transactions', {}, testBindings)

    expect(response.status).toBe(200)
    expect(Array.isArray(await response.json())).toBe(true)
  })

  it('filters inclusively by date and by any posting to an account', async () => {
    const first = await rawTransaction({ date: '2026-12-27' })
    const second = await rawTransaction({
      date: '2026-12-28',
      assetCode: 'C:MercadoPago:ARS',
    })
    await createTransaction(first)
    await createTransaction(second)

    const account = await accountId('C:MercadoPago:ARS')
    const response = await app.request(
      `/api/transactions?from=2026-12-27&to=2026-12-28&account=${account}`,
      {},
      testBindings,
    )
    const transactions = (await response.json()) as { id: string }[]

    expect(response.status).toBe(200)
    expect(transactions.map(({ id }) => id)).toEqual([second.id])
  })
})

describe('POST /api/transactions/:id/reverse', () => {
  it('creates one dated reversal with negated postings and allocations and audits it', async () => {
    const original = await rawTransaction()
    await createTransaction(original)
    const reversalId = crypto.randomUUID()
    const response = await app.request(
      `/api/transactions/${original.id}/reverse`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: reversalId, date: '2026-12-28' }),
      },
      testBindings,
    )
    expect(response.status).toBe(201)
    const result = (await response.json()) as {
      id: string
      kind: string
      date: string
      reversesId: string
      postings: { amountMinor: number }[]
      allocations: { shareMinor: number }[]
    }

    expect(result).toMatchObject({
      id: reversalId,
      kind: 'reversal',
      date: '2026-12-28',
      reversesId: original.id,
    })
    expect(result.postings.map(({ amountMinor }) => amountMinor)).toEqual([-100, 100])
    expect(result.allocations.map(({ shareMinor }) => shareMinor)).toEqual([-50, -50])

    const replay = await app.request(
      `/api/transactions/${original.id}/reverse`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: reversalId, date: '2026-12-28' }),
      },
      testBindings,
    )
    expect(replay.status).toBe(200)

    const secondReversal = await app.request(
      `/api/transactions/${original.id}/reverse`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: crypto.randomUUID(), date: '2026-12-28' }),
      },
      testBindings,
    )
    expect(secondReversal.status).toBe(409)

    const audit = await env.DB.prepare(
      'SELECT action, actor_email, entity_id FROM audit_log WHERE entity_id = ?',
    )
      .bind(reversalId)
      .first()
    expect(audit).toEqual({
      action: 'transaction.reversed',
      actor_email: actorEmail,
      entity_id: reversalId,
    })
  })
})
