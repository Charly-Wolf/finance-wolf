import { describe, expect, it } from 'vitest'
import { createRetryId } from './retryId'

describe('createRetryId', () => {
  it('keeps the ID while the request is the same', () => {
    const retry = createRetryId()

    expect(retry.idFor('a')).toBe(retry.idFor('a'))
  })

  it('gives a new ID to a different request and after a reset', () => {
    const retry = createRetryId()
    const first = retry.idFor('a')
    const second = retry.idFor('b')
    retry.reset()

    expect(second).not.toBe(first)
    expect(retry.idFor('b')).not.toBe(second)
  })
})
