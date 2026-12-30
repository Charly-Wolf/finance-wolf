import { z } from 'zod'

const currencySchema = z.enum(['ARS', 'USD', 'EUR'])
const ownerSchema = z.enum(['C', 'D', 'P'])
const safeIntegerSchema = z.number().refine(Number.isSafeInteger, 'Expected a safe integer')

const currencyBalanceSchema = z.object({
  currency: currencySchema,
  minor: safeIntegerSchema,
})

const accountBalanceSchema = z.object({
  id: z.string().min(1),
  code: z.string().min(1),
  owner: ownerSchema,
  currency: currencySchema,
  /** Null when the viewer may not see it. */
  minor: safeIntegerSchema.nullable(),
})

const personBalanceSchema = currencyBalanceSchema.extend({
  person: z.enum(['C', 'D']),
  /** Their half of the pool, and what they hold themselves; `minor` adds or takes off the debt. */
  poolMinor: safeIntegerSchema,
  ownMinor: safeIntegerSchema,
})

export const balancesResponseSchema = z.object({
  provisional: z.boolean(),
  iou: z.array(
    currencyBalanceSchema.extend({
      /**
       * The day the debt left zero or changed side, or null since the opening. Absent without debt.
       */
      since: z.string().nullable().optional(),
    }),
  ),
  pool: z.array(currencyBalanceSchema),
  accounts: z.array(accountBalanceSchema),
  people: z.array(personBalanceSchema),
})

export type BalancesResponse = z.infer<typeof balancesResponseSchema>
