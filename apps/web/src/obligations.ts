import type { PayObligationRequest } from '@finance-wolf/shared'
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

export function monthLabel(period: string, locale: 'es' | 'en'): string {
  const label = new Intl.DateTimeFormat(locale === 'es' ? 'es-AR' : 'en-US', {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  }).format(new Date(`${period}-01T00:00:00Z`))
  return locale === 'es' ? label.charAt(0).toUpperCase() + label.slice(1) : label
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
