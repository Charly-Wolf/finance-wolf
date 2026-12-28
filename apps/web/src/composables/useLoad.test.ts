import { describe, expect, it, vi } from 'vitest'
import { useLoad } from './useLoad'

describe('useLoad', () => {
  it('is loading from the start until the task ends', async () => {
    const { loading, loadFailed, load } = useLoad(() => Promise.resolve())
    expect(loading.value).toBe(true)

    await load()

    expect(loading.value).toBe(false)
    expect(loadFailed.value).toBe(false)
  })

  it('records a failure and clears it on the next attempt', async () => {
    const task = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined)
    const { loading, loadFailed, load } = useLoad(task)

    await load()
    expect(loadFailed.value).toBe(true)
    expect(loading.value).toBe(false)

    await load()
    expect(loadFailed.value).toBe(false)
  })
})
