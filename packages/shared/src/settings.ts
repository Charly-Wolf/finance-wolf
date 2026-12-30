import { z } from 'zod'

/** How many days a match against the bank can stay good; null is for ever. */
export const BANK_CHECK_DAYS_CHOICES = [7, 14, 30, 60, null] as const

export type BankCheckDays = (typeof BANK_CHECK_DAYS_CHOICES)[number]

/** Each member has their own. */
export const settingsSchema = z
  .object({
    bankCheckDays: z.union([z.literal(7), z.literal(14), z.literal(30), z.literal(60), z.null()]),
    /** Whether a money card starts hidden when the app is opened. */
    hideDollars: z.boolean(),
    hidePesos: z.boolean(),
  })
  .strict()

export type Settings = z.infer<typeof settingsSchema>

/** What is sent to change some of them. */
export const settingsPatchSchema = settingsSchema
  .partial()
  .refine((patch) => Object.keys(patch).length > 0, 'Nothing to change')

export type SettingsPatch = z.infer<typeof settingsPatchSchema>

export const DEFAULT_SETTINGS: Settings = {
  bankCheckDays: 14,
  hideDollars: true,
  hidePesos: false,
}
