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

describe('overlapping loads', () => {
  it('lets only the latest one set the state', async () => {
    const pending: { resolve: () => void; reject: (error: Error) => void }[] = []
    const current: (() => boolean)[] = []
    const { loading, loadFailed, load } = useLoad((isCurrent) => {
      current.push(isCurrent)
      return new Promise<void>((resolve, reject) => pending.push({ resolve, reject }))
    })

    const first = load()
    const second = load()
    expect(current.map((isCurrent) => isCurrent())).toEqual([false, true])

    pending[0]?.reject(new Error('late failure'))
    await first
    expect(loading.value).toBe(true)
    expect(loadFailed.value).toBe(false)

    pending[1]?.resolve()
    await second
    expect(loading.value).toBe(false)
    expect(loadFailed.value).toBe(false)
  })
})

describe('refreshing', () => {
  it('reads again without saying it is loading, and keeps quiet if that fails', async () => {
    const task = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValue(new Error('offline'))
    const { loading, loadFailed, load, refresh } = useLoad(task)
    await load()

    const done = refresh()
    expect(loading.value).toBe(false)
    await done

    expect(task).toHaveBeenCalledTimes(2)
    expect(loadFailed.value).toBe(false)
  })
})
