import { env } from 'cloudflare:workers'
import { describe, expect, it } from 'vitest'
import { categoryListSchema } from '@finance-wolf/shared'
import { app } from './app'

const origin = 'https://app.example.test'
const testBindings = {
  ...env,
  ENVIRONMENT: 'development',
  DEV_AUTH_EMAIL: 'carlos@example.test',
  MEMBERS: '{"carlos@example.test":"C"}',
}

const request = (path: string, method = 'GET', headers: HeadersInit = {}, body?: unknown) =>
  app.request(
    `${origin}${path}`,
    { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) },
    testBindings,
  )

const createCategory = (id: string, headers: HeadersInit) =>
  request('/api/categories', 'POST', headers, { id, name: `Origin ${id}`, group: 'other' })

async function category(id: string) {
  const list = categoryListSchema.parse(await (await request('/api/categories')).json())
  return list.find((entry) => entry.id === id)
}

const foreign: [string, HeadersInit][] = [
  ['another site', { 'sec-fetch-site': 'cross-site', origin: 'https://evil.example' }],
  ['a sibling subdomain', { 'sec-fetch-site': 'same-site', origin: 'https://x.example.test' }],
  ['a foreign Origin alone', { origin: 'https://evil.example' }],
  ['an opaque Origin', { origin: 'null' }],
  ['a foreign site with a forged Origin', { 'sec-fetch-site': 'cross-site', origin }],
]

describe('writes from another site', () => {
  it.each(foreign)('refuses a POST from %s and writes nothing', async (_case, headers) => {
    const id = crypto.randomUUID()
    const response = await createCategory(id, headers)

    expect(response.status).toBe(403)
    expect(await response.json()).toMatchObject({ error: { code: 'cross_site_request' } })
    expect(await category(id)).toBeUndefined()
  })

  it.each(['PATCH', 'DELETE'])('refuses a %s and changes nothing', async (method) => {
    const id = crypto.randomUUID()
    expect((await createCategory(id, { origin })).status).toBe(201)
    const before = await category(id)

    const response = await request(
      `/api/categories/${id}`,
      method,
      { 'sec-fetch-site': 'cross-site' },
      method === 'PATCH' ? { name: 'Changed' } : undefined,
    )

    expect(response.status).toBe(403)
    expect(await category(id)).toEqual(before)
  })

  it('refuses before looking at the session', async () => {
    const response = await app.request(
      `${origin}/api/categories`,
      { method: 'POST', headers: { 'sec-fetch-site': 'cross-site' } },
      env,
    )

    expect(response.status).toBe(403)
  })

  it.each<[string, HeadersInit]>([
    ['the app', { 'sec-fetch-site': 'same-origin', origin }],
    ['the user directly', { 'sec-fetch-site': 'none' }],
    ['the app in a browser without Sec-Fetch-Site', { origin }],
    ['a client that is not a browser', {}],
  ])('accepts a POST from %s', async (_case, headers) => {
    expect((await createCategory(crypto.randomUUID(), headers)).status).toBe(201)
  })

  it('still lets another site lead to the login', async () => {
    const response = await request('/api/login', 'GET', { 'sec-fetch-site': 'cross-site' })

    expect(response.status).toBe(302)
  })
})

describe('API response headers', () => {
  it.each([
    ['an answer', '/api/me', 200],
    ['a redirect', '/api/login', 302],
    ['an unknown route', '/api/nothing', 404],
  ])('protects %s', async (_case, path, status) => {
    const response = await request(path)

    expect(response.status).toBe(status)
    expect(response.headers.get('x-content-type-options')).toBe('nosniff')
    expect(response.headers.get('content-security-policy')).toBe(
      "default-src 'none'; frame-ancestors 'none'",
    )
  })
})
