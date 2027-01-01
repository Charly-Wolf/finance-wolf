import { z } from 'zod'

const currencySchema = z.enum(['ARS', 'USD', 'EUR'])
const personSchema = z.enum(['C', 'D'])
const accountIdSchema = z.string().uuid()
const safeIntegerSchema = z.number().refine(Number.isSafeInteger, 'Expected a safe integer')
const descriptionSchema = z.string().trim().min(1).max(500)
const fxRateSchema = z
  .string()
  .regex(/^(?:0|[1-9]\d*)(?:\.\d+)?$/)
  .refine((value) => /[1-9]/.test(value), 'FX rate must be greater than zero')
/** Answered only for an entry dated on or before the opening (design D24). */
const beforeOpeningSchema = z.enum(['included', 'forgotten'])
const fxSourceSchema = z.string().trim().min(1).max(200)

function isDateOnly(value: string): boolean {
  if (value.length !== 10) return false
  const year = Number(value.slice(0, 4))
  const month = Number(value.slice(5, 7))
  const day = Number(value.slice(8, 10))
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false
  if (year < 1 || month < 1 || month > 12) return false

  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  const maximumDay = daysInMonth[month - 1]
  return maximumDay !== undefined && day >= 1 && day <= maximumDay
}

export const dateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(isDateOnly, 'Expected a valid YYYY-MM-DD date')

/** What the forms need to ask about an earlier date: no amounts, which may be private. */
export const liveOpeningResponseSchema = z.object({
  opening: z.object({ id: z.string().uuid(), date: dateOnlySchema }).nullable(),
})

export type LiveOpening = NonNullable<z.infer<typeof liveOpeningResponseSchema>['opening']>

const requestMetadata = {
  id: z.string().uuid(),
  date: dateOnlySchema,
  description: descriptionSchema,
  fxRate: fxRateSchema.optional(),
  fxSource: fxSourceSchema.optional(),
  beforeOpening: beforeOpeningSchema.optional(),
  /** The opening the user was asked about: it may be corrected before the entry arrives. */
  openingId: z.string().uuid().optional(),
}

const postingSchema = z
  .object({
    accountId: accountIdSchema,
    amountMinor: safeIntegerSchema,
    currency: currencySchema,
  })
  .strict()

const allocationSchema = z
  .object({
    currency: currencySchema,
    person: personSchema,
    shareMinor: safeIntegerSchema,
  })
  .strict()

const manualTransactionSchema = z
  .object({
    ...requestMetadata,
    // By hand only an opening: everything else is a preset, which the API can check.
    kind: z.literal('opening'),
    postings: z.array(postingSchema).min(1),
    allocations: z.array(allocationSchema),
  })
  .strict()

const presetBase = z.object(requestMetadata)

const presetTransactionSchema = z.discriminatedUnion('preset', [
  presetBase
    .extend({
      preset: z.enum(['mine', 'hers', 'shared']),
      amountMinor: safeIntegerSchema,
      currency: currencySchema,
      fundingAccountId: accountIdSchema,
      categoryAccountId: accountIdSchema,
    })
    .strict(),
  presetBase
    .extend({
      preset: z.enum(['pool-to-me', 'pool-to-her']),
      amountMinor: safeIntegerSchema,
      currency: currencySchema,
      poolAccountId: accountIdSchema,
      recipientAccountId: accountIdSchema,
    })
    .strict(),
  presetBase
    .extend({
      preset: z.literal('shared-income'),
      amountMinor: safeIntegerSchema,
      currency: currencySchema,
      receivingAccountId: accountIdSchema,
      incomeAccountId: accountIdSchema,
    })
    .strict(),
  presetBase
    .extend({
      preset: z.literal('settlement'),
      amountMinor: safeIntegerSchema,
      currency: currencySchema,
      fromAccountId: accountIdSchema,
      toAccountId: accountIdSchema,
    })
    .strict(),
  presetBase
    .extend({
      preset: z.literal('usd-half'),
      arsMinor: safeIntegerSchema,
      usdMinor: safeIntegerSchema,
      poolArsAccountId: accountIdSchema,
      carlosUsdAccountId: accountIdSchema,
      danielaUsdAccountId: accountIdSchema,
      fxArsAccountId: accountIdSchema,
      fxUsdAccountId: accountIdSchema,
    })
    .strict(),
  presetBase
    .extend({
      preset: z.literal('usd-carlos'),
      arsMinor: safeIntegerSchema,
      usdMinor: safeIntegerSchema,
      poolArsAccountId: accountIdSchema,
      carlosUsdAccountId: accountIdSchema,
      fxArsAccountId: accountIdSchema,
      fxUsdAccountId: accountIdSchema,
    })
    .strict(),
  presetBase
    .extend({
      preset: z.literal('usd-daniela'),
      arsMinor: safeIntegerSchema,
      usdMinor: safeIntegerSchema,
      poolArsAccountId: accountIdSchema,
      danielaUsdAccountId: accountIdSchema,
      fxArsAccountId: accountIdSchema,
      fxUsdAccountId: accountIdSchema,
    })
    .strict(),
  presetBase
    .extend({
      preset: z.literal('usd-carlos-rest-daniela'),
      withdrawnMinor: safeIntegerSchema,
      arsMinor: safeIntegerSchema,
      usdMinor: safeIntegerSchema,
      poolArsAccountId: accountIdSchema,
      danielaArsAccountId: accountIdSchema,
      carlosUsdAccountId: accountIdSchema,
      fxArsAccountId: accountIdSchema,
      fxUsdAccountId: accountIdSchema,
    })
    .strict(),
])

export type PresetTransactionRequest = z.infer<typeof presetTransactionSchema>

export const createTransactionRequestSchema = z
  .union([manualTransactionSchema, presetTransactionSchema])
  .superRefine((request, context) => {
    if (request.beforeOpening && 'kind' in request) {
      context.addIssue({
        code: 'custom',
        path: ['beforeOpening'],
        message: 'An opening cannot be earlier than the opening',
      })
    }

    if ((request.beforeOpening === 'forgotten') !== (request.openingId !== undefined)) {
      context.addIssue({
        code: 'custom',
        path: ['openingId'],
        message: 'Exactly a forgotten entry names the opening it was missing from',
      })
    }

    const isFx = 'preset' in request && request.preset.startsWith('usd-')
    if (isFx) {
      if (!request.fxRate) {
        context.addIssue({ code: 'custom', path: ['fxRate'], message: 'FX rate is required' })
      }
      if (!request.fxSource) {
        context.addIssue({ code: 'custom', path: ['fxSource'], message: 'FX source is required' })
      }
      return
    }

    if (request.fxRate || request.fxSource) {
      context.addIssue({
        code: 'custom',
        path: ['fxRate'],
        message: 'FX metadata is only valid for FX transactions',
      })
    }
  })

export const reversalRequestSchema = z
  .object({
    id: z.string().uuid(),
    date: dateOnlySchema,
  })
  .strict()

export const replaceTransactionRequestSchema = z
  .object({
    reversalId: z.string().uuid(),
    transaction: createTransactionRequestSchema,
  })
  .strict()
  .superRefine(({ reversalId, transaction }, context) => {
    if (reversalId === transaction.id) {
      context.addIssue({
        code: 'custom',
        path: ['reversalId'],
        message: 'The reversal and the corrected entry need different IDs',
      })
    }
    if ('instanceId' in transaction && transaction.instanceId !== undefined) {
      context.addIssue({
        code: 'custom',
        path: ['transaction', 'instanceId'],
        message: 'A corrected entry cannot be linked to an obligation',
      })
    }
  })

export type CreateTransactionRequest = z.infer<typeof createTransactionRequestSchema>
export type ReplaceTransactionRequest = z.infer<typeof replaceTransactionRequestSchema>
export type ReversalRequest = z.infer<typeof reversalRequestSchema>

export const transactionListQuerySchema = z
  .object({
    from: dateOnlySchema.optional(),
    to: dateOnlySchema.optional(),
    account: accountIdSchema.optional(),
  })
  .strict()
  .superRefine((query, context) => {
    if (query.from && query.to && query.from > query.to) {
      context.addIssue({
        code: 'custom',
        path: ['from'],
        message: 'The from date must not be after the to date',
      })
    }
  })

export type TransactionListQuery = z.infer<typeof transactionListQuerySchema>

export const transactionListSchema = z.array(
  z.object({
    id: z.string().uuid(),
    date: dateOnlySchema,
    kind: z.enum(['expense', 'income', 'transfer', 'fx', 'settlement', 'reversal', 'opening']),
    description: z.string(),
    fxRate: z.string().nullable(),
    fxSource: z.string().nullable(),
    instanceId: z.string().nullable(),
    reversesId: z.string().nullable(),
    reversedById: z.string().nullable(),
    /** As it is today: a forgotten entry becomes `included` once the opening is corrected. */
    beforeOpening: beforeOpeningSchema.nullable(),
    finalized: z.boolean(),
    createdBy: z.string(),
    createdAt: z.string(),
    postings: z.array(postingSchema),
    allocations: z.array(allocationSchema),
  }),
)

export type ListedTransaction = z.infer<typeof transactionListSchema>[number]
