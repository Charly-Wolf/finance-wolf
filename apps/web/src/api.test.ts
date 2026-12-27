import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchAccounts, fetchBalances, postTransaction } from './api'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('fetchAccounts', () => {
  it('returns the active account list', async () => {
    const accounts = [
      {
        id: '00000000-0000-4000-8000-000000000001',
        code: 'P:BancoNacion:ARS',
        kind: 'asset',
        owner: 'P',
        currency: 'ARS',
        archived: false,
      },
    ]
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(accounts)))

    await expect(fetchAccounts()).resolves.toEqual(accounts)
  })

  it('rejects unsuccessful responses', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 503 })))

    await expect(fetchAccounts()).rejects.toThrow('Request failed with status 503')
  })
})

describe('postTransaction', () => {
  it('posts a typed preset request', async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ finalized: true }, { status: 201 }))
    vi.stubGlobal('fetch', fetchMock)
    const request = {
      id: '00000000-0000-4000-8000-000000000100',
      date: '2026-12-28',
      description: 'Shared expense',
      preset: 'shared' as const,
      amountMinor: 100,
      currency: 'ARS' as const,
      fundingAccountId: '00000000-0000-4000-8000-000000000101',
      categoryAccountId: '00000000-0000-4000-8000-000000000102',
    }

    await postTransaction(request)

    expect(fetchMock).toHaveBeenCalledWith('/api/transactions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(request),
    })
  })

  describe('fetchBalances', () => {
    it('returns a valid typed balance summary', async () => {
      const summary = {
        provisional: true,
        iou: [{ currency: 'ARS', minor: 100 }],
        pool: [{ currency: 'ARS', minor: 200 }],
        accounts: [
          {
            id: '00000000-0000-4000-8000-000000000001',
            code: 'C:Galicia:ARS',
            owner: 'C',
            currency: 'ARS',
            minor: 200,
          },
        ],
      }
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(summary)))

      await expect(fetchBalances()).resolves.toEqual(summary)
    })

    it('rejects an invalid balance response', async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ provisional: true })))

      await expect(fetchBalances()).rejects.toThrow('Invalid balance response')
    })
  })
})
