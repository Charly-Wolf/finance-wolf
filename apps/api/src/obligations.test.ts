import { env } from 'cloudflare:workers'
import { beforeEach, describe, expect, it } from 'vitest'
import { app } from './app'
import { obligationGenerationPeriod } from './obligations'

const actorEmail = 'carlos@example.test'
const testBindings = {
  ...env,
  ENVIRONMENT: 'development',
  DEV_AUTH_EMAIL: actorEmail,
  MEMBERS: JSON.stringify({ [actorEmail]: 'C' }),
}

async function insertFixtureTemplate() {
  const propertyId = crypto.randomUUID()
  const billerId = crypto.randomUUID()
  const templateId = crypto.randomUUID()
  const expenseAccount = await env.DB.prepare(
    "SELECT id FROM account WHERE code = 'P:Sierra:Water'",
  ).first<{ id: string }>()
  if (!expenseAccount) throw new Error('Missing water account')

  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO property
        (id, code, name, owner, identifiers)
       VALUES (?, ?, ?, 'P', '{}')`,
    ).bind(propertyId, `property-${propertyId}`, `Property ${propertyId}`),
    env.DB.prepare('INSERT INTO biller (id, code, name) VALUES (?, ?, ?)').bind(
      billerId,
      `biller-${billerId}`,
      `Biller ${billerId}`,
    ),
    env.DB.prepare(
      `INSERT INTO obligation_template
        (id, property_id, biller_id, kind, label, schedule, allocation_rule,
         expense_account_id, currency, active_from)
       VALUES (?, ?, ?, 'payment', 'Water', ?, 'shared', ?, 'ARS', '2026-01-01')`,
    ).bind(templateId, propertyId, billerId, '{"type":"monthly","dueDay":21}', expenseAccount.id),
  ])
  return templateId
}

async function insertFixtureInstance(templateId: string, period = '2026-12') {
  const instanceId = crypto.randomUUID()
  await env.DB.prepare(
    `INSERT INTO obligation_instance
      (id, template_id, period, due_date, expected_minor, responsible)
     VALUES (?, ?, ?, ?, ?, ?)`,
  )
    .bind(instanceId, templateId, period, `${period}-15`, 10_001, 'C')
    .run()
  return instanceId
}

async function setRotation() {
  await env.DB.prepare(
    "INSERT INTO rotation (period, responsible) VALUES ('2026-12', 'D') ON CONFLICT(period) DO UPDATE SET responsible = excluded.responsible",
  ).run()
}

async function generate(until: string | null = '2026-02') {
  const query = until === null ? '' : `?until=${encodeURIComponent(until)}`
  return app.request(`/api/obligations/generate${query}`, { method: 'POST' }, testBindings)
}

beforeEach(async () => {
  await env.DB.prepare('DELETE FROM rotation').run()
})

describe('POST /api/obligations/generate', () => {
  it('generates active instances and freezes responsible from rotation', async () => {
    const templateId = await insertFixtureTemplate()
    await setRotation()

    const response = await generate()
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ until: '2026-02', generated: 2 })

    const rows = await env.DB.prepare(
      `SELECT period, due_date, responsible
       FROM obligation_instance
       WHERE template_id = ?
       ORDER BY period`,
    )
      .bind(templateId)
      .all<{ period: string; due_date: string; responsible: string }>()
    expect(rows.results).toEqual([
      { period: '2026-01', due_date: '2026-01-21', responsible: 'C' },
      { period: '2026-02', due_date: '2026-02-21', responsible: 'D' },
    ])
  })

  it('is idempotent and only creates missing instances', async () => {
    await insertFixtureTemplate()
    await setRotation()

    expect(await (await generate()).json()).toEqual({ until: '2026-02', generated: 2 })
    expect(await (await generate()).json()).toEqual({ until: '2026-02', generated: 0 })
  })

  it('does not rewrite an existing responsible person after rotation changes', async () => {
    const templateId = await insertFixtureTemplate()
    await setRotation()
    await generate('2026-01')

    await env.DB.prepare(
      "INSERT INTO rotation (period, responsible) VALUES ('2026-01', 'D') ON CONFLICT(period) DO UPDATE SET responsible = excluded.responsible",
    ).run()
    await generate('2026-02')

    const rows = await env.DB.prepare(
      `SELECT period, responsible
       FROM obligation_instance
       WHERE template_id = ?
       ORDER BY period`,
    )
      .bind(templateId)
      .all<{ period: string; responsible: string }>()
    expect(rows.results).toEqual([
      { period: '2026-01', responsible: 'C' },
      { period: '2026-02', responsible: 'C' },
    ])
  })

  it.each([null, '2026', '2026-13', 'not-a-period'])(
    'rejects invalid until value %s',
    async (until) => {
      const response = await generate(until)
      expect(response.status).toBe(400)
      expect(await response.json()).toMatchObject({ error: { code: 'validation_error' } })
    },
  )

  it('fails closed when rotation is not configured', async () => {
    await insertFixtureTemplate()
    await env.DB.prepare("DELETE FROM rotation WHERE period = '2026-12'").run()

    const response = await generate('2026-01')
    expect(response.status).toBe(503)
    expect(await response.json()).toMatchObject({ error: { code: 'generation_unavailable' } })
  })

  it('requires authentication', async () => {
    const response = await app.request(
      '/api/obligations/generate?until=2026-01',
      { method: 'POST' },
      // Local `.dev.vars` must not sign the request in.
      { ...env, ENVIRONMENT: 'production' },
    )
    expect(response.status).toBe(401)
  })
})

describe('obligationGenerationPeriod', () => {
  it('targets the next Buenos Aires month from the scheduled instant', () => {
    expect(obligationGenerationPeriod(Date.parse('2026-03-01T03:00:00.000Z'))).toBe('2026-04')
  })

  it('still uses the prior Buenos Aires month before local midnight', () => {
    expect(obligationGenerationPeriod(Date.parse('2026-03-01T02:59:59.000Z'))).toBe('2026-03')
  })
})

describe('GET /api/obligations', () => {
  it('returns period instances with derived status and suggested allocation', async () => {
    const templateId = await insertFixtureTemplate()
    await insertFixtureInstance(templateId)

    const response = await app.request('/api/obligations?period=2026-12', {}, testBindings)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual([
      expect.objectContaining({
        period: '2026-12',
        dueDate: '2026-12-15',
        responsible: 'C',
        currency: 'ARS',
        status: expect.stringMatching(/paid|skipped|overdue|due-soon|open/),
        suggestedAllocation: { C: 5_001, D: 5_000 },
      }),
    ])
  })

  it('rejects an invalid period', async () => {
    const response = await app.request('/api/obligations?period=2026-13', {}, testBindings)
    expect(response.status).toBe(400)
  })
})

describe('obligation resolution routes', () => {
  it('pays an obligation with component postings and one resolution', async () => {
    const templateId = await insertFixtureTemplate()
    const instanceId = await insertFixtureInstance(templateId)
    const funding = await env.DB.prepare(
      "SELECT id FROM account WHERE code = 'P:BancoNacion:ARS'",
    ).first<{ id: string }>()
    if (!funding) throw new Error('Missing shared funding account')
    const id = crypto.randomUUID()
    const body = {
      id,
      date: '2026-12-28',
      fundingAccountId: funding.id,
      amounts: [
        { kind: 'principal', amountMinor: 10_000 },
        { kind: 'interest', amountMinor: 1 },
      ],
      allocations: [
        { person: 'C', shareMinor: 5_001 },
        { person: 'D', shareMinor: 5_000 },
      ],
    }

    const response = await app.request(
      `/api/obligations/${instanceId}/pay`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      },
      testBindings,
    )
    expect(response.status).toBe(201)
    const postings = await env.DB.prepare(
      'SELECT amount_minor, currency FROM posting WHERE txn_id = ? ORDER BY amount_minor',
    )
      .bind(id)
      .all<{ amount_minor: number; currency: string }>()
    expect(postings.results).toEqual([
      { amount_minor: -10_001, currency: 'ARS' },
      { amount_minor: 1, currency: 'ARS' },
      { amount_minor: 10_000, currency: 'ARS' },
    ])
    await expect(
      env.DB.prepare('SELECT kind, txn_id FROM obligation_resolution WHERE instance_id = ?')
        .bind(instanceId)
        .first(),
    ).resolves.toEqual({ kind: 'paid', txn_id: id })
  })

  it('replays the same payment and conflicts on a changed payload', async () => {
    const templateId = await insertFixtureTemplate()
    const instanceId = await insertFixtureInstance(templateId)
    const funding = await env.DB.prepare(
      "SELECT id FROM account WHERE code = 'P:BancoNacion:ARS'",
    ).first<{ id: string }>()
    if (!funding) throw new Error('Missing shared funding account')
    const body = {
      id: crypto.randomUUID(),
      date: '2026-12-28',
      fundingAccountId: funding.id,
      amounts: [{ kind: 'principal', amountMinor: 10_001 }],
      allocations: [
        { person: 'C', shareMinor: 5_001 },
        { person: 'D', shareMinor: 5_000 },
      ],
    }

    const request = () =>
      app.request(
        `/api/obligations/${instanceId}/pay`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        },
        testBindings,
      )
    const later = await app.request(
      `/api/obligations/${instanceId}/pay`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...body, date: '2099-01-01' }),
      },
      testBindings,
    )
    expect(later.status).toBe(400)
    expect(await later.json()).toMatchObject({
      error: { message: 'The date cannot be after today' },
    })

    expect((await request()).status).toBe(201)
    expect((await request()).status).toBe(200)
    expect(
      (
        await app.request(
          `/api/obligations/${instanceId}/pay`,
          {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ ...body, date: '2026-12-29' }),
          },
          testBindings,
        )
      ).status,
    ).toBe(409)
  })

  it('skips once and can undo a skipped resolution', async () => {
    const templateId = await insertFixtureTemplate()
    const instanceId = await insertFixtureInstance(templateId)
    const body = { id: crypto.randomUUID(), note: 'No bill this month' }
    const request = () =>
      app.request(
        `/api/obligations/${instanceId}/skip`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        },
        testBindings,
      )

    expect((await request()).status).toBe(201)
    expect((await request()).status).toBe(200)
    expect(
      (await app.request(`/api/obligations/${instanceId}/skip`, { method: 'DELETE' }, testBindings))
        .status,
    ).toBe(204)
    expect(
      await env.DB.prepare('SELECT kind FROM obligation_resolution WHERE instance_id = ?')
        .bind(instanceId)
        .first(),
    ).toBeNull()
  })

  it('returns 409 when pay races skip', async () => {
    const templateId = await insertFixtureTemplate()
    const instanceId = await insertFixtureInstance(templateId)
    const funding = await env.DB.prepare(
      "SELECT id FROM account WHERE code = 'P:BancoNacion:ARS'",
    ).first<{ id: string }>()
    if (!funding) throw new Error('Missing shared funding account')

    const [pay, skip] = await Promise.all([
      app.request(
        `/api/obligations/${instanceId}/pay`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            id: crypto.randomUUID(),
            date: '2026-12-28',
            fundingAccountId: funding.id,
            amounts: [{ kind: 'principal', amountMinor: 10_001 }],
            allocations: [
              { person: 'C', shareMinor: 5_001 },
              { person: 'D', shareMinor: 5_000 },
            ],
          }),
        },
        testBindings,
      ),
      app.request(
        `/api/obligations/${instanceId}/skip`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ id: crypto.randomUUID() }),
        },
        testBindings,
      ),
    ])
    expect([pay.status, skip.status].sort()).toEqual([201, 409])
  })

  it('clears the paid resolution when the payment transaction is reversed', async () => {
    const templateId = await insertFixtureTemplate()
    const instanceId = await insertFixtureInstance(templateId)
    const funding = await env.DB.prepare(
      "SELECT id FROM account WHERE code = 'P:BancoNacion:ARS'",
    ).first<{ id: string }>()
    if (!funding) throw new Error('Missing shared funding account')
    const paymentId = crypto.randomUUID()
    const body = {
      id: paymentId,
      date: '2026-12-28',
      fundingAccountId: funding.id,
      amounts: [{ kind: 'principal', amountMinor: 10_001 }],
      allocations: [
        { person: 'C', shareMinor: 5_001 },
        { person: 'D', shareMinor: 5_000 },
      ],
    }
    const payment = await app.request(
      `/api/obligations/${instanceId}/pay`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      },
      testBindings,
    )
    expect(payment.status).toBe(201)

    const reversal = await app.request(
      `/api/transactions/${paymentId}/reverse`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: crypto.randomUUID(), date: '2026-12-29' }),
      },
      testBindings,
    )
    expect(reversal.status).toBe(201)
    expect(
      await env.DB.prepare('SELECT kind FROM obligation_resolution WHERE instance_id = ?')
        .bind(instanceId)
        .first(),
    ).toBeNull()

    const retry = await app.request(
      `/api/obligations/${instanceId}/pay`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      },
      testBindings,
    )
    expect(retry.status).toBe(409)
  })

  it('refuses to replace a payment and keeps the obligation paid', async () => {
    const templateId = await insertFixtureTemplate()
    const instanceId = await insertFixtureInstance(templateId)
    const funding = await env.DB.prepare(
      "SELECT id FROM account WHERE code = 'P:BancoNacion:ARS'",
    ).first<{ id: string }>()
    const category = await env.DB.prepare(
      "SELECT id FROM account WHERE code = 'P:Sierra:Water'",
    ).first<{ id: string }>()
    if (!funding || !category) throw new Error('Missing seeded accounts')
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
    const paymentId = crypto.randomUUID()
    const payment = await post(`/api/obligations/${instanceId}/pay`, {
      id: paymentId,
      date: '2026-12-28',
      fundingAccountId: funding.id,
      amounts: [{ kind: 'principal', amountMinor: 100 }],
      allocations: [
        { person: 'C', shareMinor: 50 },
        { person: 'D', shareMinor: 50 },
      ],
    })
    expect(payment.status).toBe(201)

    const response = await post(`/api/transactions/${paymentId}/replace`, {
      reversalId: crypto.randomUUID(),
      transaction: {
        id: crypto.randomUUID(),
        date: '2026-12-28',
        description: 'Corrected payment',
        preset: 'shared',
        amountMinor: 80,
        currency: 'ARS',
        fundingAccountId: funding.id,
        categoryAccountId: category.id,
      },
    })

    expect(response.status).toBe(409)
    expect(
      await env.DB.prepare('SELECT txn_id FROM obligation_resolution WHERE instance_id = ?')
        .bind(instanceId)
        .first(),
    ).toEqual({ txn_id: paymentId })
  })
})

describe('GET /api/rotation', () => {
  const read = (period: string) => app.request(`/api/rotation?period=${period}`, {}, testBindings)

  it('returns the explicit turn of the month', async () => {
    await setRotation()

    expect(await (await read('2026-12')).json()).toEqual({ period: '2026-12', responsible: 'D' })
  })

  it('alternates from the earliest row for a month without one', async () => {
    await setRotation()

    expect(await (await read('2027-01')).json()).toEqual({ period: '2027-01', responsible: 'C' })
  })

  it('has no turn without a rotation', async () => {
    expect(await (await read('2026-12')).json()).toEqual({ period: '2026-12', responsible: null })
  })

  it('refuses an invalid period', async () => {
    expect((await read('2026-13')).status).toBe(400)
  })
})

describe('GET /api/obligations allocation rule', () => {
  it('says which rule each instance follows', async () => {
    const instanceId = await insertFixtureInstance(await insertFixtureTemplate(), '2031-01')

    const response = await app.request('/api/obligations?period=2031-01', {}, testBindings)
    expect(await response.json()).toMatchObject([{ id: instanceId, allocationRule: 'shared' }])
  })
})
