import { z } from 'zod'
import { dateOnlySchema } from './transaction-schemas'

export type ObligationPeriod = string
export type ObligationResponsible = 'C' | 'D'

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
