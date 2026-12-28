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
      env,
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
