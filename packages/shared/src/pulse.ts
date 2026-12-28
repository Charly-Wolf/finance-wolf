import { z } from 'zod'
import { balancesResponseSchema } from './balance-schemas'
import { obligationListItemSchema, periodSchema } from './obligations'

const countSchema = z.number().int().nonnegative()
const openObligationSchema = obligationListItemSchema.extend({
  status: z.enum(['overdue', 'due-soon', 'open']),
  resolution: z.null(),
})

export const pulseResponseSchema = z.object({
  period: periodSchema,
  month: z
    .object({
      total: countSchema,
      paid: countSchema,
      dueSoon: countSchema,
      overdue: countSchema,
    })
    .refine(
      ({ total, paid, dueSoon, overdue }) => paid + dueSoon + overdue <= total,
      'Status counts exceed total obligations',
    ),
  balances: balancesResponseSchema.omit({ accounts: true }),
  nextDue: openObligationSchema.array().max(3),
})

export type PulseResponse = z.infer<typeof pulseResponseSchema>
