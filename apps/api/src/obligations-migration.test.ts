import { env } from 'cloudflare:workers'
import { describe, expect, it } from 'vitest'

async function insertFixtureGraph() {
  const propertyId = crypto.randomUUID()
  const billerId = crypto.randomUUID()
  const templateId = crypto.randomUUID()
  const expenseAccount = await env.DB.prepare(
    "SELECT id FROM account WHERE code = 'P:Sierra:ARBA' AND kind = 'expense'",
  ).first<{ id: string }>()
  if (!expenseAccount) throw new Error('Missing fixture expense account')

  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO property
        (id, code, name, owner, partida, nomenclatura, identifiers, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(propertyId, `test-property-${propertyId}`, 'Test property', 'P', null, null, '{}', null),
    env.DB.prepare(
      'INSERT INTO biller (id, code, name, portal_url, parser_key) VALUES (?, ?, ?, ?, ?)',
    ).bind(billerId, `test-biller-${billerId}`, 'Test biller', null, null),
    env.DB.prepare(
      `INSERT INTO obligation_template
        (id, property_id, biller_id, kind, label, reference, schedule, allocation_rule, split,
         expense_account_id, currency, active_from, active_to)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      templateId,
      propertyId,
      billerId,
      'payment',
      'Test obligation',
      null,
      '{"type":"monthly","dueDay":10}',
      'shared',
      null,
      expenseAccount.id,
      'ARS',
      '2026-01-01',
      null,
    ),
  ])

  return { billerId, propertyId, templateId }
}

describe('obligation migration', () => {
  it('creates the planned tables and seeded ledger relationships', async () => {
    const tables = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('property', 'biller', 'obligation_template', 'rotation', 'obligation_instance', 'obligation_resolution') ORDER BY name",
    ).all<{ name: string }>()

    expect(tables.results.map(({ name }) => name)).toEqual([
      'biller',
      'obligation_instance',
      'obligation_resolution',
      'obligation_template',
      'property',
      'rotation',
    ])
    await expect(
      env.DB.prepare(
        "SELECT code, kind, owner, currency FROM account WHERE code = 'P:Sierra:Water'",
      ).first(),
    ).resolves.toEqual({
      code: 'P:Sierra:Water',
      kind: 'expense',
      owner: null,
      currency: 'ARS',
    })

    const { propertyId, billerId, templateId } = await insertFixtureGraph()
    expect(
      await env.DB.prepare(
        'SELECT property_id, biller_id, allocation_rule FROM obligation_template WHERE id = ?',
      )
        .bind(templateId)
        .first(),
    ).toEqual({
      property_id: propertyId,
      biller_id: billerId,
      allocation_rule: 'shared',
    })
  })

  it('enforces one generated instance per template and period', async () => {
    const { templateId } = await insertFixtureGraph()
    const values = [crypto.randomUUID(), templateId, '2026-12', '2026-12-10', null, 'C']
    await env.DB.prepare(
      `INSERT INTO obligation_instance
        (id, template_id, period, due_date, expected_minor, responsible)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
      .bind(...values)
      .run()

    await expect(
      env.DB.prepare(
        `INSERT INTO obligation_instance
          (id, template_id, period, due_date, expected_minor, responsible)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
        .bind(crypto.randomUUID(), templateId, '2026-12', '2026-12-10', null, 'D')
        .run(),
    ).rejects.toThrow()
  })

  it('requires a transaction for paid resolutions but not skipped ones', async () => {
    const { templateId } = await insertFixtureGraph()
    const skippedId = crypto.randomUUID()
    const paidId = crypto.randomUUID()
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO obligation_instance
          (id, template_id, period, due_date, expected_minor, responsible)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).bind(skippedId, templateId, '2026-11', '2026-11-10', null, 'C'),
      env.DB.prepare(
        `INSERT INTO obligation_instance
          (id, template_id, period, due_date, expected_minor, responsible)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).bind(paidId, templateId, '2026-12', '2026-12-10', null, 'D'),
    ])
    await env.DB.prepare(
      `INSERT INTO obligation_resolution
        (instance_id, kind, txn_id, resolved_by, resolved_at)
       VALUES (?, 'skipped', NULL, ?, ?)`,
    )
      .bind(skippedId, 'fixture@example.test', '2026-11-10T12:00:00.000Z')
      .run()

    await expect(
      env.DB.prepare(
        `INSERT INTO obligation_resolution
          (instance_id, kind, txn_id, resolved_by, resolved_at)
         VALUES (?, 'paid', NULL, ?, ?)`,
      )
        .bind(paidId, 'fixture@example.test', '2026-12-10T12:00:00.000Z')
        .run(),
    ).rejects.toThrow()
  })

  it('allows only one resolution per obligation instance', async () => {
    const { templateId } = await insertFixtureGraph()
    const instanceId = crypto.randomUUID()
    await env.DB.prepare(
      `INSERT INTO obligation_instance
        (id, template_id, period, due_date, expected_minor, responsible)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
      .bind(instanceId, templateId, '2026-12', '2026-12-10', null, 'C')
      .run()

    const insert = (kind: 'paid' | 'skipped') =>
      env.DB.prepare(
        `INSERT INTO obligation_resolution
          (instance_id, kind, txn_id, resolved_by, resolved_at)
         VALUES (?, ?, NULL, ?, ?)`,
      )
        .bind(instanceId, kind, 'fixture@example.test', '2026-12-10T12:00:00.000Z')
        .run()

    await insert('skipped')
    await expect(insert('skipped')).rejects.toThrow()
  })
})
