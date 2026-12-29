import {
  createCategorySchema,
  updateCategorySchema,
  type Category,
  type CategoryGroup,
} from '@finance-wolf/shared'
import { Hono, type Context } from 'hono'
import type { AuthBindings, AuthVariables } from './auth'

type RouteEnv = { Bindings: Env & AuthBindings; Variables: AuthVariables }

type CategoryRow = {
  id: string
  name: string
  category_group: CategoryGroup
  icon: string
  archived: number
  turns: number
  used: number
  billed: number
  ars: string
  usd: string
}

/** True for the category in `?` when a bill books its payments on one of its accounts. */
const BILLED = `SELECT 1 FROM obligation_template o
  JOIN account a ON a.id = o.expense_account_id WHERE a.category_id = ?`

export const categoryRoutes = new Hono<RouteEnv>()

const fail = (c: Context<RouteEnv>, status: 400 | 404 | 409, code: string, message: string) =>
  c.json({ error: { code, message } }, status)

const notFound = (c: Context<RouteEnv>) => fail(c, 404, 'not_found', 'Category not found')

function auditStatement(
  c: Context<RouteEnv>,
  action: string,
  categoryId: string,
  data: unknown,
  condition: string,
  ...bindings: string[]
) {
  return c.env.DB.prepare(
    `INSERT INTO audit_log (id, at, actor_email, action, entity, entity_id, data)
     SELECT ?, ?, ?, ?, 'category', ?, ? WHERE ${condition}`,
  ).bind(
    crypto.randomUUID(),
    new Date().toISOString(),
    c.get('member').email,
    action,
    categoryId,
    JSON.stringify(data),
    ...bindings,
  )
}

function findCategory(db: D1Database, id: string) {
  return db
    .prepare('SELECT name, category_group, icon, archived, turns FROM category WHERE id = ?')
    .bind(id)
    .first<Pick<CategoryRow, 'name' | 'category_group' | 'icon' | 'archived' | 'turns'>>()
}

function isDuplicateName(error: unknown): boolean {
  return error instanceof Error && error.message.includes('UNIQUE constraint failed')
}

const duplicateName = (c: Context<RouteEnv>) =>
  fail(c, 409, 'duplicate_name', 'The group already has a category with that name')

categoryRoutes.get('/api/categories', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT c.id, c.name, c.category_group, c.icon, c.archived, c.turns,
            ars.id AS ars, usd.id AS usd,
            EXISTS (SELECT 1 FROM posting p WHERE p.account_id IN (ars.id, usd.id)) AS used,
            EXISTS (SELECT 1 FROM obligation_template o
                    WHERE o.expense_account_id IN (ars.id, usd.id)) AS billed
     FROM category c
     JOIN account ars ON ars.category_id = c.id AND ars.currency = 'ARS'
     JOIN account usd ON usd.category_id = c.id AND usd.currency = 'USD'
     ORDER BY c.rowid`,
  ).all<CategoryRow>()

  return c.json(
    results.map((row): Category => ({
      id: row.id,
      name: row.name,
      group: row.category_group,
      icon: row.icon,
      archived: row.archived === 1,
      turns: row.turns === 1,
      used: row.used === 1,
      billed: row.billed === 1,
      accounts: { ARS: row.ars, USD: row.usd },
    })),
  )
})

categoryRoutes.post('/api/categories', async (c) => {
  const parsed = createCategorySchema.safeParse(await c.req.json().catch(() => undefined))
  if (!parsed.success) return fail(c, 400, 'validation_error', 'Invalid category')
  const { id, name, group, icon = 'more', turns = false } = parsed.data

  const account = (currency: 'ARS' | 'USD', suffix: string) =>
    c.env.DB.prepare(
      `INSERT INTO account (id, code, kind, currency, category_id)
       VALUES (?, ?, 'expense', ?, ?)`,
    ).bind(crypto.randomUUID(), `Expense:${id}${suffix}`, currency, id)

  try {
    await c.env.DB.batch([
      c.env.DB.prepare(
        'INSERT INTO category (id, name, category_group, icon, turns) VALUES (?, ?, ?, ?, ?)',
      ).bind(id, name, group, icon, turns ? 1 : 0),
      account('ARS', ''),
      account('USD', ':USD'),
      auditStatement(c, 'category.create', id, { name, group, icon, turns }, '1'),
    ])
  } catch (error) {
    // A retry of the same request is a success; the same ID for something else is not.
    const existing = await findCategory(c.env.DB, id)
    if (existing) {
      const same =
        existing.name === name &&
        existing.category_group === group &&
        existing.icon === icon &&
        existing.turns === (turns ? 1 : 0)
      return same ? c.body(null, 200) : fail(c, 409, 'conflict', 'The ID is already in use')
    }
    if (isDuplicateName(error)) return duplicateName(c)
    throw error
  }
  return c.body(null, 201)
})

categoryRoutes.patch('/api/categories/:id', async (c) => {
  const parsed = updateCategorySchema.safeParse(await c.req.json().catch(() => undefined))
  if (!parsed.success) return fail(c, 400, 'validation_error', 'Invalid category')
  const id = c.req.param('id')
  if (!(await findCategory(c.env.DB, id))) return notFound(c)
  const { name, group, icon, turns, archived } = parsed.data

  try {
    const [updated] = await c.env.DB.batch([
      c.env.DB.prepare(
        `UPDATE category
         SET name = COALESCE(?, name), category_group = COALESCE(?, category_group),
             icon = COALESCE(?, icon), turns = COALESCE(?, turns),
             archived = MAX(archived, ?)
         WHERE id = ? AND (? = 0 OR NOT EXISTS (${BILLED}))`,
      ).bind(
        name ?? null,
        group ?? null,
        icon ?? null,
        turns === undefined ? null : Number(turns),
        archived ? 1 : 0,
        id,
        archived ? 1 : 0,
        id,
      ),
      // Right after the update: changes() tells whether it happened.
      auditStatement(c, 'category.update', id, parsed.data, 'changes() = 1'),
      c.env.DB.prepare(
        `UPDATE account SET archived = 1
         WHERE category_id = ? AND EXISTS (SELECT 1 FROM category WHERE id = ? AND archived = 1)`,
      ).bind(id, id),
    ])
    if (updated?.meta.changes === 0) {
      return fail(c, 409, 'category_billed', 'A bill uses this category')
    }
  } catch (error) {
    if (isDuplicateName(error)) return duplicateName(c)
    throw error
  }
  return c.body(null, 204)
})

categoryRoutes.delete('/api/categories/:id', async (c) => {
  const id = c.req.param('id')
  const existing = await findCategory(c.env.DB, id)
  if (!existing) return notFound(c)

  try {
    // Foreign keys from postings and bills reject the whole batch.
    await c.env.DB.batch([
      auditStatement(
        c,
        'category.delete',
        id,
        {
          name: existing.name,
          group: existing.category_group,
          icon: existing.icon,
          turns: existing.turns === 1,
        },
        'EXISTS (SELECT 1 FROM category WHERE id = ?)',
        id,
      ),
      c.env.DB.prepare('DELETE FROM account WHERE category_id = ?').bind(id),
      c.env.DB.prepare('DELETE FROM category WHERE id = ?').bind(id),
    ])
  } catch (error) {
    if (error instanceof Error && error.message.includes('FOREIGN KEY constraint failed')) {
      return fail(c, 409, 'category_in_use', 'The category has movements or bills')
    }
    throw error
  }
  return c.body(null, 204)
})
