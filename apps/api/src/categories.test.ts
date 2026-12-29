import { env } from 'cloudflare:workers'
import { describe, expect, it } from 'vitest'
import { categoryListSchema, type Category } from '@finance-wolf/shared'
import { app } from './app'

const testBindings = {
  ...env,
  ENVIRONMENT: 'development',
  DEV_AUTH_EMAIL: 'carlos@example.test',
  MEMBERS: '{"carlos@example.test":"C"}',
}

const request = (path: string, method = 'GET', body?: unknown) =>
  app.request(
    path,
    {
      method,
      ...(body === undefined
        ? {}
        : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    },
    testBindings,
  )

async function list(): Promise<Category[]> {
  return categoryListSchema.parse(await (await request('/api/categories')).json())
}

const find = async (id: string) => (await list()).find((category) => category.id === id)

async function create(name: string, group = 'other') {
  const id = crypto.randomUUID()
  const response = await request('/api/categories', 'POST', { id, name, group })
  expect(response.status).toBe(201)
  return id
}

async function errorCode(response: Response) {
  return (await response.json<{ error: { code: string } }>()).error.code
}

/** A finalized expense of the pool on the category's account. */
async function spendOn(accountId: string) {
  const id = crypto.randomUUID()
  const response = await request('/api/transactions', 'POST', {
    id,
    date: '2026-12-28',
    description: 'Category test',
    preset: 'shared',
    amountMinor: 100,
    currency: 'ARS',
    fundingAccountId: (
      await env.DB.prepare("SELECT id FROM account WHERE code = 'P:BancoNacion:ARS'").first<{
        id: string
      }>()
    )?.id,
    categoryAccountId: accountId,
  })
  expect(response.status).toBe(201)
}

/** A bill whose default expense is the category's account. */
async function billOn(accountId: string) {
  const property = crypto.randomUUID()
  const biller = crypto.randomUUID()
  await env.DB.batch([
    env.DB.prepare("INSERT INTO property (id, code, name, owner) VALUES (?, ?, 'House', 'P')").bind(
      property,
      property,
    ),
    env.DB.prepare("INSERT INTO biller (id, code, name) VALUES (?, ?, 'Biller')").bind(
      biller,
      biller,
    ),
    env.DB.prepare(
      `INSERT INTO obligation_template
         (id, property_id, biller_id, kind, label, schedule, allocation_rule, expense_account_id, currency)
       VALUES (?, ?, ?, 'payment', 'Bill', '{"freq":"monthly","day":1}', 'shared', ?, 'ARS')`,
    ).bind(crypto.randomUUID(), property, biller, accountId),
  ])
}

describe('categories API', () => {
  it('lists the seeded categories with their two accounts', async () => {
    const water = (await list())[0]

    expect(water).toMatchObject({
      name: 'Agua',
      group: 'sierra',
      icon: 'drop',
      archived: false,
      used: false,
      billed: false,
    })
    expect(Object.keys(water?.accounts ?? {})).toEqual(['ARS', 'USD'])
  })

  it('creates a category with an ARS and a USD account, safe to send twice', async () => {
    const body = { id: crypto.randomUUID(), name: ' Jardín ', group: 'sierra' }

    expect((await request('/api/categories', 'POST', body)).status).toBe(201)
    expect((await request('/api/categories', 'POST', body)).status).toBe(200)
    expect((await request('/api/categories', 'POST', { ...body, name: 'Otro' })).status).toBe(409)

    const created = await find(body.id)
    expect(created).toMatchObject({ name: 'Jardín', group: 'sierra', icon: 'more' })
    const accounts = await (await request('/api/accounts')).json<Record<string, unknown>[]>()
    const own = accounts.filter((account) => account.id === created?.accounts.ARS)
    expect(own).toMatchObject([
      {
        kind: 'expense',
        currency: 'ARS',
        category: { name: 'Jardín', group: 'sierra', icon: 'more', turns: false },
      },
    ])
  })

  it('refuses a name already used in the group, whatever its case', async () => {
    await create('Mascotas')

    const response = await request('/api/categories', 'POST', {
      id: crypto.randomUUID(),
      name: 'MASCOTAS',
      group: 'other',
    })

    expect(response.status).toBe(409)
    expect(await errorCode(response)).toBe('duplicate_name')
  })

  it.each([
    { name: '', group: 'other' },
    { name: 'Sin grupo', group: 'mars' },
  ])('rejects %o', async (body) => {
    const response = await request('/api/categories', 'POST', { id: crypto.randomUUID(), ...body })

    expect(response.status).toBe(400)
  })

  it('renames and moves a category, and audits it', async () => {
    const id = await create('Auto')

    const response = await request(`/api/categories/${id}`, 'PATCH', {
      name: 'Vehículo',
      group: 'ezeiza',
    })

    expect(response.status).toBe(204)
    expect(await find(id)).toMatchObject({ name: 'Vehículo', group: 'ezeiza' })
    const audit = await env.DB.prepare(
      'SELECT action FROM audit_log WHERE entity_id = ? ORDER BY rowid',
    )
      .bind(id)
      .all<{ action: string }>()
    expect(audit.results.map((row) => row.action)).toEqual(['category.create', 'category.update'])
  })

  it('deletes a category that was never used, with its accounts', async () => {
    const id = await create('Efímera')

    expect((await request(`/api/categories/${id}`, 'DELETE')).status).toBe(204)

    expect(await find(id)).toBeUndefined()
    const left = await env.DB.prepare('SELECT id FROM account WHERE category_id = ?').bind(id).all()
    expect(left.results).toEqual([])
  })

  it('archives a used category instead of deleting it', async () => {
    const id = await create('Usada')
    const accountId = (await find(id))?.accounts.ARS ?? ''
    await spendOn(accountId)

    const refused = await request(`/api/categories/${id}`, 'DELETE')
    expect(refused.status).toBe(409)
    expect(await errorCode(refused)).toBe('category_in_use')
    expect(await find(id)).toMatchObject({ used: true, archived: false })

    expect((await request(`/api/categories/${id}`, 'PATCH', { archived: true })).status).toBe(204)
    expect(await find(id)).toMatchObject({ archived: true })
    const accounts = await env.DB.prepare('SELECT archived FROM account WHERE category_id = ?')
      .bind(id)
      .all()
    expect(accounts.results).toEqual([{ archived: 1 }, { archived: 1 }])
  })

  it('keeps a category that a bill uses: no delete and no archive', async () => {
    const id = await create('Con factura')
    await billOn((await find(id))?.accounts.ARS ?? '')

    expect((await request(`/api/categories/${id}`, 'DELETE')).status).toBe(409)
    const refused = await request(`/api/categories/${id}`, 'PATCH', { archived: true })

    expect(refused.status).toBe(409)
    expect(await errorCode(refused)).toBe('category_billed')
    expect(await find(id)).toMatchObject({ archived: false, billed: true })
  })

  it('answers 404 for a category that does not exist', async () => {
    const id = crypto.randomUUID()

    expect((await request(`/api/categories/${id}`, 'PATCH', { name: 'X' })).status).toBe(404)
    expect((await request(`/api/categories/${id}`, 'DELETE')).status).toBe(404)
  })

  it('stores a listed icon on create and edit, and audits it', async () => {
    const id = crypto.randomUUID()
    const body = { id, name: 'Cortar el pasto', group: 'other', icon: 'mower' }

    expect((await request('/api/categories', 'POST', body)).status).toBe(201)
    expect((await find(id))?.icon).toBe('mower')
    // The retry of the same request succeeds; another icon under the same ID does not.
    expect((await request('/api/categories', 'POST', body)).status).toBe(200)
    expect((await request('/api/categories', 'POST', { ...body, icon: 'leaf' })).status).toBe(409)

    expect((await request(`/api/categories/${id}`, 'PATCH', { icon: 'leaf' })).status).toBe(204)
    expect((await find(id))?.icon).toBe('leaf')
    await request(`/api/categories/${id}`, 'PATCH', { name: 'Jardinero' })
    expect((await find(id))?.icon).toBe('leaf')

    const audit = await env.DB.prepare(
      "SELECT data FROM audit_log WHERE entity_id = ? AND action = 'category.create'",
    )
      .bind(id)
      .first<{ data: string }>()
    expect(JSON.parse(audit?.data ?? '{}')).toMatchObject({ icon: 'mower' })
  })

  it('refuses an icon that is not listed', async () => {
    const id = await create('Sin ícono')
    expect((await find(id))?.icon).toBe('more')

    const created = await request('/api/categories', 'POST', {
      id: crypto.randomUUID(),
      name: 'Inventado',
      group: 'other',
      icon: 'rocket',
    })
    expect(created.status).toBe(400)
    expect((await request(`/api/categories/${id}`, 'PATCH', { icon: 'rocket' })).status).toBe(400)
    expect((await find(id))?.icon).toBe('more')
  })

  it('has no turns unless asked, and keeps them until changed', async () => {
    const plain = await create('Sin turnos', 'sierra')
    expect((await find(plain))?.turns).toBe(false)

    const id = crypto.randomUUID()
    const body = { id, name: 'Gas', group: 'other', turns: true }
    expect((await request('/api/categories', 'POST', body)).status).toBe(201)
    expect((await request('/api/categories', 'POST', body)).status).toBe(200)
    const other = { ...body, turns: false }
    expect((await request('/api/categories', 'POST', other)).status).toBe(409)

    await request(`/api/categories/${id}`, 'PATCH', { name: 'Garrafa' })
    expect((await find(id))?.turns).toBe(true)
    await request(`/api/categories/${id}`, 'PATCH', { turns: false })
    expect((await find(id))?.turns).toBe(false)
  })

  it('says on each expense account whether it is paid by turns', async () => {
    const accounts = await (
      await request('/api/accounts')
    ).json<{ code: string; category?: { turns: boolean } }[]>()
    const turns = (code: string) => accounts.find((item) => item.code === code)?.category?.turns

    expect(turns('P:Sierra:Water')).toBe(true)
    expect(turns('C:Ezeiza:Municipal')).toBe(false)
  })
})
