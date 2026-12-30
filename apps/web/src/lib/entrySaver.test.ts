import { beforeEach, describe, expect, it, vi } from 'vitest'
import { isTransactionSaved, postTransaction, RequestError } from './api'
import { createEntrySaver } from './entrySaver'

vi.mock('./api', async (original) => ({
  ...(await original<typeof import('./api')>()),
  postTransaction: vi.fn(),
  isTransactionSaved: vi.fn(),
}))

const post = vi.mocked(postTransaction)
const stored = vi.mocked(isTransactionSaved)
const entry = (amountMinor: number) => (id: string) => ({
  id,
  date: '2026-12-30',
  description: 'Pago',
  preset: 'settlement' as const,
  amountMinor,
  currency: 'ARS' as const,
  fromAccountId: '00000000-0000-4000-8000-000000000001',
  toAccountId: '00000000-0000-4000-8000-000000000002',
})
const lost = new TypeError('answer lost')
const ids = () => post.mock.calls.map(([request]) => request.id)

beforeEach(() => {
  post.mockReset().mockResolvedValue()
  stored.mockReset().mockResolvedValue(false)
})

describe('createEntrySaver', () => {
  it('gives each saved entry its own ID, also when they are equal', async () => {
    const saver = createEntrySaver()
    expect(await saver.save(entry(1))).toBe('saved')
    expect(await saver.save(entry(1))).toBe('saved')

    expect(new Set(ids()).size).toBe(2)
    expect(stored).not.toHaveBeenCalled()
  })

  it.each([
    ['a lost answer', lost],
    ['a server error', new RequestError(503)],
  ])('looks for the entry after %s', async (_, error) => {
    const saver = createEntrySaver()
    post.mockRejectedValueOnce(error)
    stored.mockResolvedValueOnce(true)

    expect(await saver.save(entry(1))).toBe('saved')
    expect(stored).toHaveBeenCalledWith(ids()[0], '2026-12-30')
    expect(saver.pending()).toBe(false)
  })

  it('keeps the ID of a try that was not found, as it may still be stored', async () => {
    const saver = createEntrySaver()
    post.mockRejectedValueOnce(lost)

    expect(await saver.save(entry(1))).toBe('failed')
    expect(await saver.save(entry(1))).toBe('saved')
    expect(new Set(ids()).size).toBe(1)
  })

  it('sends a changed entry only once the unclear one is known not to be stored', async () => {
    const saver = createEntrySaver()
    post.mockRejectedValueOnce(lost)
    stored.mockRejectedValueOnce(lost).mockRejectedValueOnce(lost)

    expect(await saver.save(entry(1))).toBe('unknown')
    expect(await saver.save(entry(2))).toBe('unknown')
    expect(post).toHaveBeenCalledTimes(1)

    expect(await saver.save(entry(2))).toBe('saved')
    expect(new Set(ids()).size).toBe(2)
  })

  it('never sends a changed entry while the earlier one is stored', async () => {
    const saver = createEntrySaver()
    post.mockRejectedValueOnce(lost)
    stored.mockRejectedValueOnce(lost).mockResolvedValue(true)
    await saver.save(entry(1))

    expect(await saver.save(entry(2))).toBe('earlier')
    expect(await saver.save(entry(2))).toBe('earlier')
    expect(post).toHaveBeenCalledTimes(1)
  })

  it('passes a refusal on, without forgetting an earlier unclear try', async () => {
    const saver = createEntrySaver()
    const refusal = new RequestError(409, 'before_cutoff')
    post.mockRejectedValueOnce(refusal)
    await expect(saver.save(entry(1))).rejects.toBe(refusal)
    expect(saver.pending()).toBe(false)

    post.mockRejectedValueOnce(lost).mockRejectedValueOnce(refusal)
    await saver.save(entry(1))
    await expect(saver.save(entry(1))).rejects.toBe(refusal)
    expect(saver.pending()).toBe(true)
  })
})
