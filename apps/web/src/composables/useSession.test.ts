import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiFetch } from '../lib/apiFetch'
import { checkSession, person, session } from './useSession'

const member = { email: 'c@example.test', person: 'C' }

// What `redirect: 'manual'` yields when Cloudflare Access sends the request to its login page.
function accessRedirect(): Response {
  const response = new Response(null)
  Object.defineProperty(response, 'type', { value: 'opaqueredirect' })
  Object.defineProperty(response, 'ok', { value: false })
  return response
}

function stubFetch(result: Response | Error) {
  const fetchMock = vi.fn(() =>
    result instanceof Error ? Promise.reject(result) : Promise.resolve(result),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('checkSession', () => {
  it('asks GET /api/me without following redirects', async () => {
    const fetchMock = stubFetch(Response.json(member))

    await checkSession()

    expect(fetchMock).toHaveBeenCalledWith('/api/me', { redirect: 'manual' })
    expect(session.value).toBe('signed-in')
  })

  it('keeps who signed in', async () => {
    stubFetch(Response.json({ email: 'd@example.test', person: 'D' }))

    await checkSession()

    expect(person.value).toBe('D')
  })

  it.each([
    ['an Access login redirect', accessRedirect(), 'signed-out'],
    ['a 401', new Response('', { status: 401 }), 'signed-out'],
    ['a 403', new Response('', { status: 403 }), 'not-member'],
    ['a 503', new Response('', { status: 503 }), 'unavailable'],
    ['a page that is not the API', new Response('<html></html>'), 'unavailable'],
    ['JSON without a member', Response.json({}), 'unavailable'],
    ['a network failure', new TypeError('offline'), 'unavailable'],
  ])('treats %s as %s', async (_name, result, expected) => {
    stubFetch(result)

    await checkSession()

    expect(session.value).toBe(expected)
  })
})

describe('apiFetch', () => {
  it('signs the app out when the session expires mid-use', async () => {
    stubFetch(Response.json(member))
    await checkSession()
    stubFetch(accessRedirect())

    await apiFetch('/api/balances')

    expect(session.value).toBe('signed-out')
  })

  it('keeps the app open on other failures', async () => {
    stubFetch(Response.json(member))
    await checkSession()
    stubFetch(new Response('', { status: 409 }))

    await apiFetch('/api/transactions', { method: 'POST' })

    expect(session.value).toBe('signed-in')
  })
})
