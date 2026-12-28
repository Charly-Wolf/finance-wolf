import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiFetch, onSessionLost } from './apiFetch'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('apiFetch', () => {
  it.each([
    [401, 'signed-out'],
    [403, 'not-member'],
  ])('reports a %s as %s', async (status, reason) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status })))
    const listener = vi.fn()
    onSessionLost(listener)

    await apiFetch('/api/balances')

    expect(listener).toHaveBeenCalledWith(reason)
  })
})
