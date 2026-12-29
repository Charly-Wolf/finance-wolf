import { describe, expect, it } from 'vitest'
import { beforeOpeningNow } from './before-opening'

describe('beforeOpeningNow', () => {
  it.each([
    ['an ordinary entry', null, null, 'live', null],
    ['an ordinary entry without an opening', null, null, null, null],
    ['an entry the opening included', 'included', null, 'live', 'included'],
    ['an entry forgotten by the live opening', 'forgotten', 'live', 'live', 'forgotten'],
    ['an entry forgotten by a corrected opening', 'forgotten', 'old', 'live', 'included'],
    ['a forgotten entry while no opening is live', 'forgotten', 'old', null, 'included'],
  ] as const)('answers for %s', (_, beforeOpening, openingId, liveOpeningId, expected) => {
    expect(beforeOpeningNow({ beforeOpening, openingId }, liveOpeningId)).toBe(expected)
  })
})
