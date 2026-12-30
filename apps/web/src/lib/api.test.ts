import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  fetchAccounts,
  fetchBalances,
  fetchObligations,
  fetchPulse,
  fetchTransactions,
  payObligation,
  postTransaction,
  isBeforeCutoff,
  RequestError,
  skipObligation,
  undoSkipObligation,
} from './api'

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

describe('RequestError', () => {
  it('carries the API error code', async () => {
    const body = { error: { code: 'before_cutoff', message: 'refused' } }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(body, { status: 409 })))

    const error = await fetchAccounts().catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(RequestError)
    expect(error).toMatchObject({ status: 409, code: 'before_cutoff' })
    expect(isBeforeCutoff(error)).toBe(true)
  })

  it('has no code when the answer is not the API error shape', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>', { status: 502 })))

    const error = await fetchAccounts().catch((caught: unknown) => caught)

    expect(error).toMatchObject({ status: 502, code: undefined })
    expect(isBeforeCutoff(error)).toBe(false)
  })
})

describe('fetchTransactions', () => {
  it('asks for a range, or for every entry', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(Response.json([])))
    vi.stubGlobal('fetch', fetchMock)

    await fetchTransactions('2026-12-01', '2026-12-31')
    await fetchTransactions()

    expect(fetchMock.mock.calls.map((call: unknown[]) => call[0])).toEqual([
      '/api/transactions?from=2026-12-01&to=2026-12-31',
      '/api/transactions',
    ])
  })
})

describe('postTransaction', () => {
  it('gives up on a request that gets no answer', async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({}, { status: 201 }))
    vi.stubGlobal('fetch', fetchMock)

    await postTransaction({} as Parameters<typeof postTransaction>[0])

    expect(fetchMock.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal)
  })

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
      signal: expect.any(AbortSignal),
      redirect: 'manual',
    })
  })

  describe('fetchBalances', () => {
    it('returns a valid typed balance summary', async () => {
      const summary = {
        provisional: true,
        iou: [{ currency: 'ARS', minor: 100 }],
        pool: [{ currency: 'ARS', minor: 200 }],
        people: [{ person: 'C', currency: 'ARS', minor: 150, poolMinor: 150, ownMinor: 0 }],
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

  describe('fetchPulse', () => {
    it('returns a valid typed M2 dashboard snapshot', async () => {
      const pulse = {
        period: '2026-12',
        month: { total: 1, paid: 0, dueSoon: 1, overdue: 0 },
        balances: {
          provisional: true,
          iou: [{ currency: 'ARS', minor: 100 }],
          pool: [{ currency: 'ARS', minor: 200 }],
          people: [{ person: 'C', currency: 'ARS', minor: 150, poolMinor: 150, ownMinor: 0 }],
        },
        nextDue: [],
      }
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(pulse)))

      await expect(fetchPulse()).resolves.toEqual(pulse)
    })
  })

  describe('obligation API', () => {
    const item = {
      id: '00000000-0000-4000-8000-000000000500',
      period: '2026-12',
      dueDate: '2026-12-21',
      expectedMinor: 10_000,
      currency: 'ARS',
      responsible: 'C',
      allocationRule: 'shared',
      note: null,
      property: { code: 'sierra', name: 'Sierra' },
      biller: { code: 'coopersive', name: 'Coopersive', portalUrl: null },
      label: 'Electricidad',
      reference: '01682',
      suggestedAllocation: { C: 5_000, D: 5_000 },
      status: 'open',
      resolution: null,
    }

    it('fetches and validates a month', async () => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json([item])))
      await expect(fetchObligations('2026-12')).resolves.toEqual([item])
    })

    it('posts pay, skip, and undo requests', async () => {
      const fetchMock = vi
        .fn()
        .mockImplementation(() => Promise.resolve(Response.json({}, { status: 201 })))
      vi.stubGlobal('fetch', fetchMock)
      const pay = {
        id: '00000000-0000-4000-8000-000000000501',
        date: '2026-12-28',
        fundingAccountId: '00000000-0000-4000-8000-000000000502',
        amounts: [{ kind: 'principal' as const, amountMinor: 10_000 }],
        allocations: [
          { person: 'C' as const, shareMinor: 5_000 },
          { person: 'D' as const, shareMinor: 5_000 },
        ],
      }

      await payObligation(item.id, pay)
      await skipObligation(item.id, {
        id: '00000000-0000-4000-8000-000000000503',
        note: 'No bill',
      })
      fetchMock.mockImplementation(() => Promise.resolve(new Response(null, { status: 204 })))
      await undoSkipObligation(item.id)

      expect(fetchMock).toHaveBeenCalledTimes(3)
      expect(fetchMock).toHaveBeenNthCalledWith(
        1,
        `/api/obligations/${item.id}/pay`,
        expect.objectContaining({ method: 'POST' }),
      )
      expect(fetchMock).toHaveBeenNthCalledWith(
        2,
        `/api/obligations/${item.id}/skip`,
        expect.objectContaining({ method: 'POST' }),
      )
      expect(fetchMock).toHaveBeenNthCalledWith(
        3,
        `/api/obligations/${item.id}/skip`,
        expect.objectContaining({ method: 'DELETE' }),
      )
    })
  })
})
