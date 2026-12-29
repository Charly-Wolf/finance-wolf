import { env } from 'cloudflare:workers'
import { describe, expect, it } from 'vitest'
import { incomeConceptListSchema, type IncomeConcept } from '@finance-wolf/shared'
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

async function list(): Promise<IncomeConcept[]> {
  return incomeConceptListSchema.parse(await (await request('/api/income-concepts')).json())
}

const find = async (id: string) => (await list()).find((concept) => concept.id === id)

async function create(name: string) {
  const id = crypto.randomUUID()
  const response = await request('/api/income-concepts', 'POST', { id, name })
  expect(response.status).toBe(201)
  return id
}

async function errorCode(response: Response) {
  return (await response.json<{ error: { code: string } }>()).error.code
}

const accountId = async (code: string) =>
  (await env.DB.prepare('SELECT id FROM account WHERE code = ?').bind(code).first<{ id: string }>())
    ?.id

/** A shared income of 101 US cents into Carlos's dollars. */
async function receive(incomeAccountId: string) {
  const id = crypto.randomUUID()
  const response = await request('/api/transactions', 'POST', {
    id,
    date: '2026-12-28',
    description: 'Concept test',
    preset: 'shared-income',
    amountMinor: 101,
    currency: 'USD',
    receivingAccountId: await accountId('C:BancoNacion:USD:Carlos'),
    incomeAccountId,
  })
  expect(response.status).toBe(201)
  return id
}

describe('income concepts API', () => {
  it('creates one with an income account in ARS and USD', async () => {
    const id = await create('Venta de muebles')

    expect(await find(id)).toMatchObject({
      name: 'Venta de muebles',
      icon: 'wallet',
      archived: false,
      used: false,
    })
    const concept = await find(id)
    const accounts = (await (await request('/api/accounts')).json()) as {
      id: string
      kind: string
      code: string
      concept?: unknown
    }[]
    expect(accounts.find((account) => account.id === concept?.accounts.USD)).toMatchObject({
      kind: 'income',
      code: `P:Income:${id}:USD`,
      concept: { name: 'Venta de muebles', icon: 'wallet' },
    })
  })

  it('replays the same creation and refuses the ID for another', async () => {
    const id = crypto.randomUUID()
    const body = { id, name: 'Reintegro', icon: 'receipt' }

    expect((await request('/api/income-concepts', 'POST', body)).status).toBe(201)
    expect((await request('/api/income-concepts', 'POST', body)).status).toBe(200)
    const other = await request('/api/income-concepts', 'POST', { ...body, name: 'Otro' })
    expect(other.status).toBe(409)
  })

  it('refuses a name already in use, whatever the case', async () => {
    const response = await request('/api/income-concepts', 'POST', {
      id: crypto.randomUUID(),
      name: 'pensión',
    })

    expect(response.status).toBe(409)
    expect(await errorCode(response)).toBe('duplicate_name')
  })

  it('renames one and gives it another icon', async () => {
    const id = await create('Propina')

    const response = await request(`/api/income-concepts/${id}`, 'PATCH', {
      name: 'Propinas',
      icon: 'gift',
    })

    expect(response.status).toBe(204)
    expect(await find(id)).toMatchObject({ name: 'Propinas', icon: 'gift' })
  })

  it('splits a dollar income 50/50 and archives its concept without changing it', async () => {
    const id = await create('Alquiler en dólares')
    const concept = await find(id)
    const txn = await receive(concept!.accounts.USD)

    const refused = await request(`/api/income-concepts/${id}`, 'DELETE')
    expect(await errorCode(refused)).toBe('concept_in_use')
    expect((await request(`/api/income-concepts/${id}`, 'PATCH', { archived: true })).status).toBe(
      204,
    )

    expect(await find(id)).toMatchObject({ archived: true, used: true })
    const { results } = await env.DB.prepare(
      'SELECT person, share_minor AS share FROM allocation WHERE txn_id = ? ORDER BY person',
    )
      .bind(txn)
      .all<{ person: string; share: number }>()
    expect(results.map((row) => row.share).sort()).toEqual([-50, -51].sort())
    const { results: accounts } = await env.DB.prepare(
      'SELECT archived FROM account WHERE income_concept_id = ?',
    )
      .bind(id)
      .all()
    expect(accounts).toEqual([{ archived: 1 }, { archived: 1 }])
  })

  it('deletes one never used and keeps the audit', async () => {
    const id = await create('Borrable')

    expect((await request(`/api/income-concepts/${id}`, 'DELETE')).status).toBe(204)

    expect(await find(id)).toBeUndefined()
    const { results } = await env.DB.prepare(
      'SELECT action FROM audit_log WHERE entity_id = ? ORDER BY rowid',
    )
      .bind(id)
      .all()
    expect(results).toEqual([
      { action: 'income_concept.create' },
      { action: 'income_concept.delete' },
    ])
  })
})
