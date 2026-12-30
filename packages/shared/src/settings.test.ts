import { describe, expect, it } from 'vitest'
import { settingsSchema } from './settings'

describe('settingsSchema', () => {
  it.each([7, 14, 30, 60, null])('accepts %s days for an old bank check', (bankCheckDays) => {
    expect(settingsSchema.safeParse({ bankCheckDays }).success).toBe(true)
  })

  it.each([{}, { bankCheckDays: 15 }, { bankCheckDays: '14' }, { bankCheckDays: 14, other: 1 }])(
    'refuses %o',
    (settings) => {
      expect(settingsSchema.safeParse(settings).success).toBe(false)
    },
  )
})
