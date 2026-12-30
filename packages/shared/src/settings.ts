import { z } from 'zod'

/** How many days a match against the bank can stay good; null is for ever. */
export const BANK_CHECK_DAYS_CHOICES = [7, 14, 30, 60, null] as const

export type BankCheckDays = (typeof BANK_CHECK_DAYS_CHOICES)[number]

/** One for both members. */
export const settingsSchema = z
  .object({
    bankCheckDays: z.union([z.literal(7), z.literal(14), z.literal(30), z.literal(60), z.null()]),
  })
  .strict()

export type Settings = z.infer<typeof settingsSchema>

export const DEFAULT_SETTINGS: Settings = { bankCheckDays: 14 }
