import {
  createIncomeConceptSchema,
  updateIncomeConceptSchema,
  type IncomeConcept,
} from '@finance-wolf/shared'
import { Hono, type Context } from 'hono'
import type { AuthBindings, AuthVariables } from './auth'

type RouteEnv = { Bindings: Env & AuthBindings; Variables: AuthVariables }

type ConceptRow = {
  id: string
  name: string
  icon: string
  archived: number
  used: number
  ars: string
  usd: string
}

export const incomeConceptRoutes = new Hono<RouteEnv>()

const fail = (c: Context<RouteEnv>, status: 400 | 404 | 409, code: string, message: string) =>
  c.json({ error: { code, message } }, status)

const notFound = (c: Context<RouteEnv>) => fail(c, 404, 'not_found', 'Income concept not found')

function auditStatement(
  c: Context<RouteEnv>,
  action: string,
  conceptId: string,
  data: unknown,
  condition: string,
  ...bindings: string[]
) {
  return c.env.DB.prepare(
    `INSERT INTO audit_log (id, at, actor_email, action, entity, entity_id, data)
     SELECT ?, ?, ?, ?, 'income_concept', ?, ? WHERE ${condition}`,
  ).bind(
    crypto.randomUUID(),
    new Date().toISOString(),
    c.get('member').email,
    action,
    conceptId,
    JSON.stringify(data),
    ...bindings,
  )
}

function findConcept(db: D1Database, id: string) {
  return db
    .prepare('SELECT name, icon, archived FROM income_concept WHERE id = ?')
    .bind(id)
    .first<Pick<ConceptRow, 'name' | 'icon' | 'archived'>>()
}

function isDuplicateName(error: unknown): boolean {
  return error instanceof Error && error.message.includes('UNIQUE constraint failed')
}

const duplicateName = (c: Context<RouteEnv>) =>
  fail(c, 409, 'duplicate_name', 'There is already an income concept with that name')

incomeConceptRoutes.get('/api/income-concepts', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT c.id, c.name, c.icon, c.archived, ars.id AS ars, usd.id AS usd,
            EXISTS (SELECT 1 FROM posting p WHERE p.account_id IN (ars.id, usd.id)) AS used
     FROM income_concept c
     JOIN account ars ON ars.income_concept_id = c.id AND ars.currency = 'ARS'
     JOIN account usd ON usd.income_concept_id = c.id AND usd.currency = 'USD'
     ORDER BY c.rowid`,
  ).all<ConceptRow>()

  return c.json(
    results.map((row): IncomeConcept => ({
      id: row.id,
      name: row.name,
      icon: row.icon,
      archived: row.archived === 1,
      used: row.used === 1,
      accounts: { ARS: row.ars, USD: row.usd },
    })),
  )
})

incomeConceptRoutes.post('/api/income-concepts', async (c) => {
  const parsed = createIncomeConceptSchema.safeParse(await c.req.json().catch(() => undefined))
  if (!parsed.success) return fail(c, 400, 'validation_error', 'Invalid income concept')
  const { id, name, icon = 'wallet' } = parsed.data

  // The `P:` prefix is what makes an income shared (entry-rules).
  const account = (currency: 'ARS' | 'USD', suffix: string) =>
    c.env.DB.prepare(
      `INSERT INTO account (id, code, kind, currency, income_concept_id)
       VALUES (?, ?, 'income', ?, ?)`,
    ).bind(crypto.randomUUID(), `P:Income:${id}${suffix}`, currency, id)

  try {
    await c.env.DB.batch([
      c.env.DB.prepare('INSERT INTO income_concept (id, name, icon) VALUES (?, ?, ?)').bind(
        id,
        name,
        icon,
      ),
      account('ARS', ''),
      account('USD', ':USD'),
      auditStatement(c, 'income_concept.create', id, { name, icon }, '1'),
    ])
  } catch (error) {
    // A retry of the same request is a success; the same ID for something else is not.
    const existing = await findConcept(c.env.DB, id)
    if (existing) {
      const same = existing.name === name && existing.icon === icon
      return same ? c.body(null, 200) : fail(c, 409, 'conflict', 'The ID is already in use')
    }
    if (isDuplicateName(error)) return duplicateName(c)
    throw error
  }
  return c.body(null, 201)
})

incomeConceptRoutes.patch('/api/income-concepts/:id', async (c) => {
  const parsed = updateIncomeConceptSchema.safeParse(await c.req.json().catch(() => undefined))
  if (!parsed.success) return fail(c, 400, 'validation_error', 'Invalid income concept')
  const id = c.req.param('id')
  if (!(await findConcept(c.env.DB, id))) return notFound(c)
  const { name, icon, archived } = parsed.data

  try {
    await c.env.DB.batch([
      c.env.DB.prepare(
        `UPDATE income_concept
         SET name = COALESCE(?, name), icon = COALESCE(?, icon), archived = MAX(archived, ?)
         WHERE id = ?`,
      ).bind(name ?? null, icon ?? null, archived ? 1 : 0, id),
      // Right after the update: changes() tells whether it happened.
      auditStatement(c, 'income_concept.update', id, parsed.data, 'changes() = 1'),
      c.env.DB.prepare(
        `UPDATE account SET archived = 1
         WHERE income_concept_id = ?
           AND EXISTS (SELECT 1 FROM income_concept WHERE id = ? AND archived = 1)`,
      ).bind(id, id),
    ])
  } catch (error) {
    if (isDuplicateName(error)) return duplicateName(c)
    throw error
  }
  return c.body(null, 204)
})

incomeConceptRoutes.delete('/api/income-concepts/:id', async (c) => {
  const id = c.req.param('id')
  const existing = await findConcept(c.env.DB, id)
  if (!existing) return notFound(c)

  try {
    // The foreign key from postings rejects the whole batch.
    await c.env.DB.batch([
      auditStatement(
        c,
        'income_concept.delete',
        id,
        { name: existing.name, icon: existing.icon },
        'EXISTS (SELECT 1 FROM income_concept WHERE id = ?)',
        id,
      ),
      c.env.DB.prepare('DELETE FROM account WHERE income_concept_id = ?').bind(id),
      c.env.DB.prepare('DELETE FROM income_concept WHERE id = ?').bind(id),
    ])
  } catch (error) {
    if (error instanceof Error && error.message.includes('FOREIGN KEY constraint failed')) {
      return fail(c, 409, 'concept_in_use', 'The income concept has movements')
    }
    throw error
  }
  return c.body(null, 204)
})
