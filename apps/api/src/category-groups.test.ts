import { env } from 'cloudflare:workers'
import { describe, expect, it } from 'vitest'
import { categoryGroupListSchema, categoryListSchema } from '@finance-wolf/shared'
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

const groups = async () =>
  categoryGroupListSchema.parse(await (await request('/api/category-groups')).json())
const categories = async () =>
  categoryListSchema.parse(await (await request('/api/categories')).json())
const errorCode = async (response: Response) =>
  (await response.json<{ error: { code: string } }>()).error.code

async function createGroup(name: string) {
  const id = crypto.randomUUID()
  expect((await request('/api/category-groups', 'POST', { id, name })).status).toBe(201)
  return id
}

describe('category groups', () => {
  it('start as the owner asked, keeping every category where it was', async () => {
    expect((await groups()).map(({ name }) => name)).toEqual([
      'Sierra',
      'Depto Ezeiza Carlos',
      'Casa Ezeiza',
      'Otros',
    ])
    const inEzeiza = (await categories()).filter(({ group }) => group === 'ezeiza')
    expect(inEzeiza.map(({ name }) => name)).toEqual(['Municipal', 'ARBA'])
  })

  it('are created once, renamed and deleted while empty', async () => {
    const id = await createGroup('Campo')
    const retry = await request('/api/category-groups', 'POST', { id, name: 'Campo' })
    expect(retry.status).toBe(200)

    expect((await request(`/api/category-groups/${id}`, 'PATCH', { name: 'Quinta' })).status).toBe(
      204,
    )
    expect((await groups()).find((group) => group.id === id)?.name).toBe('Quinta')
    expect((await request(`/api/category-groups/${id}`, 'DELETE')).status).toBe(204)
    expect((await groups()).some((group) => group.id === id)).toBe(false)
  })

  it('refuse a repeated name, and keep "Otros" and any group with categories', async () => {
    const repeated = await request('/api/category-groups', 'POST', {
      id: crypto.randomUUID(),
      name: 'sierra',
    })
    expect(await errorCode(repeated)).toBe('duplicate_name')

    for (const method of ['PATCH', 'DELETE']) {
      const other = await request('/api/category-groups/other', method, { name: 'Varios' })
      expect(await errorCode(other)).toBe('fixed_group')
    }
    const full = await request('/api/category-groups/sierra', 'DELETE')
    expect(await errorCode(full)).toBe('group_in_use')
  })

  it('take categories, each used by both or by one of them', async () => {
    const group = await createGroup('Depósito')
    const id = crypto.randomUUID()
    const body = { id, name: 'Alarma', group, usedBy: 'C' }
    expect((await request('/api/categories', 'POST', body)).status).toBe(201)
    const find = async () => (await categories()).find((category) => category.id === id)
    expect(await find()).toMatchObject({ group, usedBy: 'C' })

    await request(`/api/categories/${id}`, 'PATCH', { name: 'Alarma nueva' })
    expect(await find()).toMatchObject({ usedBy: 'C' })
    await request(`/api/categories/${id}`, 'PATCH', { usedBy: null })
    expect(await find()).toMatchObject({ usedBy: null })

    const unknown = await request('/api/categories', 'POST', {
      id: crypto.randomUUID(),
      name: 'Sin grupo',
      group: crypto.randomUUID(),
    })
    expect(await errorCode(unknown)).toBe('unknown_group')
  })
})
