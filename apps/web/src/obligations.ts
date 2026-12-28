import {
  calculateIouDeltas,
  type AccountOwner,
  type Currency,
  type LedgerAccount,
  type PayObligationRequest,
} from '@finance-wolf/shared'
import { parseAmountMinor } from './quick-add'

type PaymentFields = {
  principal: string
  interest: string
  extra: string
  C: number
  D: number
}

export function currentPeriod(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(now)
  const year = parts.find((part) => part.type === 'year')?.value
  const month = parts.find((part) => part.type === 'month')?.value
  if (!year || !month) throw new Error('Could not determine obligation period')
  return `${year}-${month}`
}

export function shiftPeriod(period: string, offset: number): string {
  const [yearText, monthText] = period.split('-')
  const year = Number(yearText)
  const month = Number(monthText)
  const index = year * 12 + month - 1 + offset
  const shiftedYear = Math.floor(index / 12)
  const shiftedMonth = (index % 12) + 1
  return `${shiftedYear.toString().padStart(4, '0')}-${shiftedMonth.toString().padStart(2, '0')}`
}

export function monthLabel(period: string): string {
  const label = new Intl.DateTimeFormat('es-AR', {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  }).format(new Date(`${period}-01T00:00:00Z`))
  return label.charAt(0).toUpperCase() + label.slice(1)
}

export function allocationToRequest(
  fields: PaymentFields,
): Pick<PayObligationRequest, 'amounts' | 'allocations'> {
  const amounts = (['principal', 'interest', 'extra'] as const).flatMap((kind) => {
    const amountMinor = parseAmountMinor(fields[kind])
    return amountMinor === undefined ? [] : [{ kind, amountMinor }]
  })
  return {
    amounts,
    allocations: [
      { person: 'C', shareMinor: fields.C },
      { person: 'D', shareMinor: fields.D },
    ],
  }
}

export function validatePaymentAmounts(
  principal: string,
  interest: string,
  extra: string,
  allocations: PayObligationRequest['allocations'],
): boolean {
  const { amounts } = allocationToRequest({
    principal,
    interest,
    extra,
    C: 0,
    D: 0,
  })
  const total = amounts.reduce((sum, amount) => sum + amount.amountMinor, 0)
  const allocated = allocations.reduce((sum, allocation) => sum + allocation.shareMinor, 0)
  return amounts.length > 0 && total === allocated
}

export type ObligationIcon = 'zap' | 'drop' | 'landmark' | 'building' | 'briefcase'

export function obligationIcon(label: string): ObligationIcon {
  const text = label.toLocaleLowerCase('es-AR')
  if (/luz|electric/.test(text)) return 'zap'
  if (/agua|sanitario|water/.test(text)) return 'drop'
  if (/arba|inmobiliario/.test(text)) return 'landmark'
  if (/abl|municipal|impuesto|tax/.test(text)) return 'building'
  return 'briefcase'
}

export function todayInBuenosAires(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Argentina/Buenos_Aires',
    day: '2-digit',
  }).formatToParts(now)
  const day = parts.find((part) => part.type === 'day')?.value
  if (!day) throw new Error('Could not determine the Buenos Aires date')
  return `${currentPeriod(now)}-${day}`
}

function dayNumber(date: string): number {
  const [year = 0, month = 0, day = 0] = date.split('-').map(Number)
  // Count years from March so that the leap day falls at the end.
  const shiftedYear = month > 2 ? year : year - 1
  const shiftedMonth = (month + 9) % 12
  return (
    365 * shiftedYear +
    Math.floor(shiftedYear / 4) -
    Math.floor(shiftedYear / 100) +
    Math.floor(shiftedYear / 400) +
    Math.floor((153 * shiftedMonth + 2) / 5) +
    day
  )
}

export function daysUntil(date: string, today: string): number {
  return dayNumber(date) - dayNumber(today)
}

export function shortMonthLabel(period: string): string {
  const label = new Intl.DateTimeFormat('es-AR', { timeZone: 'UTC', month: 'short' })
    .format(new Date(`${period}-01T00:00:00Z`))
    .replace('.', '')
  return label.charAt(0).toUpperCase() + label.slice(1)
}

export function shortDate(date: string): string {
  return `${Number(date.slice(8))} ${shortMonthLabel(date.slice(0, 7)).toLocaleLowerCase('es-AR')}`
}

export function parseShareMinor(value: string): number | undefined {
  if (/^(0([.,]0{1,2})?)?$/.test(value.trim())) return 0
  return parseAmountMinor(value)
}

/** Change in what Daniela owes Carlos, or undefined while the payment does not add up. */
export function paymentIouDelta(
  funding: { id: string; owner: AccountOwner; currency: Currency },
  payment: Pick<PayObligationRequest, 'amounts' | 'allocations'>,
): number | undefined {
  const { currency } = funding
  // The API knows the real expense account; its identity does not change the IOU.
  const expense: LedgerAccount = { id: 'expense', currency, kind: 'expense' }
  const accounts = new Map<string, LedgerAccount>([
    [funding.id, { ...funding, kind: 'asset' }],
    [expense.id, expense],
  ])
  const total = payment.amounts.reduce((sum, { amountMinor }) => sum + amountMinor, 0)
  try {
    return calculateIouDeltas(
      {
        postings: [
          { accountId: expense.id, amountMinor: total, currency },
          { accountId: funding.id, amountMinor: -total, currency },
        ],
        allocations: payment.allocations.map((allocation) => ({ ...allocation, currency })),
      },
      accounts,
    )[currency]
  } catch {
    return undefined
  }
}
