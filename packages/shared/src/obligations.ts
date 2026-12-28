import { z } from 'zod'
import { splitPoolAmount } from './ledger'
import { dateOnlySchema } from './transaction-schemas'

export type ObligationPeriod = string
export type ObligationResponsible = 'C' | 'D'
export type ObligationAllocationRule = 'rotation' | 'shared' | 'split' | 'carlos' | 'daniela'

export const periodSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Expected a valid YYYY-MM period')

export const scheduleSchema = z.discriminatedUnion('type', [
  z
    .object({
      type: z.literal('monthly'),
      dueDay: z.number().int().min(1).max(31),
    })
    .passthrough(),
  z
    .object({
      type: z.literal('bimonthly'),
      dueDay: z.number().int().min(1).max(31),
      startMonth: z.number().int().min(1).max(12),
    })
    .passthrough(),
  z
    .object({
      type: z.literal('annual'),
      dueMonth: z.number().int().min(1).max(12),
      dueDay: z.number().int().min(1).max(31),
    })
    .passthrough(),
  z
    .object({
      type: z.literal('installments'),
      dueDates: z.array(dateOnlySchema).min(1),
    })
    .passthrough(),
])

export type ObligationSchedule = z.infer<typeof scheduleSchema>
export type ObligationOccurrence = {
  period: ObligationPeriod
  dueDate: string
}

function monthIndex(period: string): number {
  const year = Number(period.slice(0, 4))
  const month = Number(period.slice(5, 7))
  return year * 12 + month - 1
}

function periodFromIndex(index: number): string {
  const year = Math.floor(index / 12)
  const month = (index % 12) + 1
  return `${year.toString().padStart(4, '0')}-${month.toString().padStart(2, '0')}`
}

export function shiftObligationPeriod(period: string, months: number): string {
  periodSchema.parse(period)
  if (!Number.isSafeInteger(months)) throw new Error('Month shift must be a safe integer')
  return periodFromIndex(monthIndex(period) + months)
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
    return leap ? 29 : 28
  }
  return [4, 6, 9, 11].includes(month) ? 30 : 31
}

function dueDate(period: string, dueDay: number): string {
  const year = Number(period.slice(0, 4))
  const month = Number(period.slice(5, 7))
  const day = Math.min(dueDay, daysInMonth(year, month))
  return `${period}-${day.toString().padStart(2, '0')}`
}

function activeOnDate(date: string, activeFrom: string | null, activeTo: string | null): boolean {
  return (activeFrom === null || date >= activeFrom) && (activeTo === null || date <= activeTo)
}

export function generateObligationOccurrences(
  schedule: ObligationSchedule,
  activeFrom: string | null,
  activeTo: string | null,
  until: string,
): ObligationOccurrence[] {
  periodSchema.parse(until)
  if (activeFrom !== null) dateOnlySchema.parse(activeFrom)
  if (activeTo !== null) dateOnlySchema.parse(activeTo)

  if (schedule.type === 'installments') {
    return schedule.dueDates
      .slice()
      .sort()
      .filter((date) => date.slice(0, 7) <= until && activeOnDate(date, activeFrom, activeTo))
      .map((date) => ({ period: date.slice(0, 7), dueDate: date }))
  }

  const startPeriod = activeFrom?.slice(0, 7) ?? until.slice(0, 7)
  const endIndex = monthIndex(until)
  const occurrences: ObligationOccurrence[] = []
  for (let index = monthIndex(startPeriod); index <= endIndex; index += 1) {
    const period = periodFromIndex(index)
    const month = Number(period.slice(5, 7))
    if (schedule.type === 'annual' && month !== schedule.dueMonth) continue
    if (schedule.type === 'bimonthly' && Math.abs(month - schedule.startMonth) % 2 !== 0) {
      continue
    }

    const date = dueDate(period, schedule.dueDay)
    if (activeOnDate(date, activeFrom, activeTo)) occurrences.push({ period, dueDate: date })
  }
  return occurrences
}

export function responsibleForPeriod(
  period: string,
  anchorPeriod: string,
  anchorResponsible: ObligationResponsible,
  explicitRotations: Readonly<Record<string, ObligationResponsible>> = {},
): ObligationResponsible {
  const explicit = explicitRotations[period]
  if (explicit) return explicit

  const distance = Math.abs(monthIndex(period) - monthIndex(anchorPeriod))
  if (distance % 2 === 0) return anchorResponsible
  return anchorResponsible === 'C' ? 'D' : 'C'
}

const safeIntegerSchema = z.number().refine(Number.isSafeInteger, 'Expected a safe integer')
const positiveMinorSchema = safeIntegerSchema.refine(
  (value) => value > 0,
  'Expected a positive amount',
)
const personSchema = z.enum(['C', 'D'])

export const splitSchema = z
  .object({
    C: safeIntegerSchema,
    D: safeIntegerSchema,
  })
  .strict()

export function calculateObligationAllocation(
  totalMinor: number,
  rule: ObligationAllocationRule,
  responsible: ObligationResponsible,
  split: z.infer<typeof splitSchema> | null,
): { C: number; D: number } {
  if (!Number.isSafeInteger(totalMinor) || totalMinor < 0) {
    throw new Error('Obligation total must be a non-negative safe integer')
  }

  switch (rule) {
    case 'shared': {
      const { carlosMinor, sisterMinor } = splitPoolAmount(totalMinor)
      return { C: carlosMinor, D: sisterMinor }
    }
    case 'carlos':
      return { C: totalMinor, D: 0 }
    case 'daniela':
      return { C: 0, D: totalMinor }
    case 'rotation':
      return responsible === 'C' ? { C: totalMinor, D: 0 } : { C: 0, D: totalMinor }
    case 'split': {
      const parsed = splitSchema.safeParse(split)
      if (!parsed.success || parsed.data.C + parsed.data.D !== totalMinor) {
        throw new Error('Obligation split must add up to the total')
      }
      return parsed.data
    }
  }
}

/** Who paid: the funding account's owner. P is the 50/50 pool. */
export type ObligationPayer = 'C' | 'D' | 'P'

/**
 * Who bears a whole rotation bill: the turn holder when it is paid from a personal account.
 * Null means 50/50: paid from the pool, or the turn is not used.
 */
export function rotationBearer(
  payer: ObligationPayer,
  turn: ObligationResponsible | null,
): ObligationResponsible | null {
  return payer === 'P' ? null : turn
}

export function suggestRotationSplit(
  totalMinor: number,
  payer: ObligationPayer,
  turn: ObligationResponsible | null,
): { C: number; D: number } {
  const bearer = rotationBearer(payer, turn)
  return bearer
    ? calculateObligationAllocation(totalMinor, 'rotation', bearer, null)
    : calculateObligationAllocation(totalMinor, 'shared', 'C', null)
}

export const rotationTurnSchema = z.object({
  period: periodSchema,
  responsible: z.enum(['C', 'D']).nullable(),
})

export type RotationTurn = z.infer<typeof rotationTurnSchema>

const allocationSchema = z
  .object({
    person: personSchema,
    shareMinor: safeIntegerSchema.nonnegative(),
  })
  .strict()

const payAmountSchema = z
  .object({
    kind: z.enum(['principal', 'interest', 'extra']),
    amountMinor: positiveMinorSchema,
  })
  .strict()

export const payObligationRequestSchema = z
  .object({
    id: z.string().uuid(),
    date: dateOnlySchema,
    description: z.string().trim().min(1).max(500).optional(),
    fundingAccountId: z.string().uuid(),
    amounts: z.array(payAmountSchema).min(1),
    allocations: z
      .array(allocationSchema)
      .length(2)
      .superRefine((allocations, context) => {
        if (
          allocations.filter(({ person }) => person === 'C').length !== 1 ||
          allocations.filter(({ person }) => person === 'D').length !== 1
        ) {
          context.addIssue({
            code: 'custom',
            message: 'Expected exactly one C and one D allocation',
          })
        }
      }),
  })
  .strict()
  .superRefine((request, context) => {
    const amount = request.amounts.reduce((total, item) => total + item.amountMinor, 0)
    const allocated = request.allocations.reduce(
      (total, allocation) => total + allocation.shareMinor,
      0,
    )
    if (!Number.isSafeInteger(amount) || !Number.isSafeInteger(allocated) || amount !== allocated) {
      context.addIssue({
        code: 'custom',
        path: ['allocations'],
        message: 'Allocation shares must match payment components',
      })
    }
  })

export type PayObligationRequest = z.infer<typeof payObligationRequestSchema>

export const skipObligationRequestSchema = z
  .object({
    id: z.string().uuid(),
    note: z.string().trim().min(1).max(500).optional(),
  })
  .strict()

export type SkipObligationRequest = z.infer<typeof skipObligationRequestSchema>

export const obligationListItemSchema = z.object({
  id: z.string().uuid(),
  period: periodSchema,
  dueDate: dateOnlySchema,
  expectedMinor: safeIntegerSchema.nullable(),
  currency: z.enum(['ARS', 'USD', 'EUR']),
  responsible: personSchema,
  allocationRule: z.enum(['rotation', 'shared', 'split', 'carlos', 'daniela']),
  note: z.string().nullable(),
  property: z.object({ code: z.string(), name: z.string() }).strict(),
  biller: z
    .object({
      code: z.string(),
      name: z.string(),
      portalUrl: z.string().nullable(),
    })
    .strict(),
  label: z.string(),
  reference: z.string().nullable(),
  suggestedAllocation: splitSchema.nullable(),
  status: z.enum(['paid', 'skipped', 'overdue', 'due-soon', 'open']),
  resolution: z
    .object({
      kind: z.enum(['paid', 'skipped']),
      transactionId: z.string().nullable(),
    })
    .nullable(),
})

export type ObligationListItem = z.infer<typeof obligationListItemSchema>
