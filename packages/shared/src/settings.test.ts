import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, settingsPatchSchema, settingsSchema } from './settings'

describe('settings of one person', () => {
  it.each([7, 14, 30, 60, null])('accepts %s days for an old bank check', (bankCheckDays) => {
    expect(settingsPatchSchema.safeParse({ bankCheckDays }).success).toBe(true)
  })

  it('hides the dollars and not the pesos until told otherwise', () => {
    expect(settingsSchema.parse(DEFAULT_SETTINGS)).toEqual({
      bankCheckDays: 14,
      hideDollars: true,
      hidePesos: false,
    })
  })

  it.each([{}, { bankCheckDays: 15 }, { hidePesos: 'true' }, { bankCheckDays: 14, other: 1 }])(
    'refuses the change %o',
    (change) => {
      expect(settingsPatchSchema.safeParse(change).success).toBe(false)
    },
  )
})
