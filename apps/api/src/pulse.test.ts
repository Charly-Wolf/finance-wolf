import { env } from 'cloudflare:workers'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { pulseResponseSchema } from '@finance-wolf/shared'
import { app } from './app'

const actorEmail = 'carlos@example.test'
const testBindings = {
  ...env,
  ENVIRONMENT: 'development',
  DEV_AUTH_EMAIL: actorEmail,
  MEMBERS: JSON.stringify({ [actorEmail]: 'C' }),
}

async function seedPulseFixtures() {
  const propertyId = crypto.randomUUID()
  const billerId = crypto.randomUUID()
  const expenseAccount = await env.DB.prepare(
    "SELECT id FROM account WHERE code = 'P:Sierra:Water'",
  ).first<{ id: string }>()
  if (!expenseAccount) throw new Error('Missing water account')

  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO property (id, code, name, owner, identifiers)
       VALUES (?, ?, ?, 'P', '{}')`,
    ).bind(propertyId, 'pulse-sierra', 'Pulse Sierra'),
    env.DB.prepare('INSERT INTO biller (id, code, name) VALUES (?, ?, ?)').bind(
      billerId,
      'pulse-biller',
      'Pulse Biller',
    ),
  ])

  const dates = [
    { period: '2026-12', dueDate: '2026-12-27' },
    { period: '2026-12', dueDate: '2026-12-30' },
    { period: '2027-01', dueDate: '2027-01-10' },
    { period: '2026-12', dueDate: '2026-12-29' },
  ]
  const instances: { id: string; label: string }[] = []
  for (const [index, { period, dueDate }] of dates.entries()) {
    const templateId = crypto.randomUUID()
    const instanceId = crypto.randomUUID()
    const label = `Pulse ${index + 1}`
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO obligation_template
          (id, property_id, biller_id, kind, label, schedule, allocation_rule,
           expense_account_id, currency, active_from)
         VALUES (?, ?, ?, 'payment', ?, '{"type":"monthly","dueDay":21}', 'shared', ?, 'ARS',
                 '2026-01-01')`,
      ).bind(templateId, propertyId, billerId, label, expenseAccount.id),
      env.DB.prepare(
        `INSERT INTO obligation_instance
          (id, template_id, period, due_date, expected_minor, responsible)
         VALUES (?, ?, ?, ?, 10001, 'C')`,
      ).bind(instanceId, templateId, period, dueDate),
    ])
    instances.push({ id: instanceId, label })
  }

  const skipped = instances[3]
  if (!skipped) throw new Error('Missing skipped fixture')
  await env.DB.prepare(
    `INSERT INTO obligation_resolution
      (instance_id, kind, txn_id, resolved_by, resolved_at)
     VALUES (?, 'skipped', NULL, ?, '2026-12-28T00:00:00.000Z')`,
  )
    .bind(skipped.id, actorEmail)
    .run()

  return instances
}

afterEach(() => {
  vi.useRealTimers()
})

describe('GET /api/pulse', () => {
  it('summarizes the Buenos Aires month, balances, and next open obligations', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-28T15:00:00.000Z'))
    const instances = await seedPulseFixtures()

    const firstResponse = await app.request('/api/pulse', {}, testBindings)
    expect(firstResponse.status).toBe(200)
    const first = pulseResponseSchema.parse(await firstResponse.json())

    expect(first.period).toBe('2026-12')
    expect(first.month).toEqual({ total: 2, paid: 0, dueSoon: 1, overdue: 1 })
    expect(first.balances.iou.map(({ currency }) => currency)).toEqual(['ARS', 'EUR', 'USD'])
    expect('accounts' in first.balances).toBe(false)
    expect(first.balances.people.map(({ person }) => person)).toContain('D')
    expect(first.nextDue.map(({ label }) => label)).toEqual(['Pulse 1', 'Pulse 2', 'Pulse 3'])

    const dueSoon = instances[1]
    if (!dueSoon) throw new Error('Missing due-soon fixture')
    const fundingAccount = await env.DB.prepare(
      "SELECT id FROM account WHERE code = 'P:BancoNacion:ARS'",
    ).first<{ id: string }>()
    if (!fundingAccount) throw new Error('Missing pool account')
    const payment = await app.request(
      `/api/obligations/${dueSoon.id}/pay`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          id: crypto.randomUUID(),
          date: '2026-12-28',
          fundingAccountId: fundingAccount.id,
          amounts: [{ kind: 'principal', amountMinor: 10_001 }],
          allocations: [
            { person: 'C', shareMinor: 5_001 },
            { person: 'D', shareMinor: 5_000 },
          ],
        }),
      },
      testBindings,
    )
    expect(payment.status).toBe(201)

    const afterPayment = await app.request('/api/pulse', {}, testBindings)
    const pulse = pulseResponseSchema.parse(await afterPayment.json())
    expect(pulse.month).toEqual({ total: 2, paid: 1, dueSoon: 0, overdue: 1 })
    expect(pulse.nextDue.map(({ label }) => label)).toEqual(['Pulse 1', 'Pulse 3'])
  })
})
