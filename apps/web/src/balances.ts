import type { Currency, PresetTransactionRequest } from '@finance-wolf/shared'

export type SettlementDirection = 'd-to-c' | 'c-to-d' | 'settled'

type SettlementInput = {
  id: string
  date: string
  description: string
  amountMinor: number
  currency: Currency
  iouMinor: number
  carlosAccountId: string
  danielaAccountId: string
}

export function formatMoneyMinor(minor: number, currency: Currency, locale: string): string {
  const absolute = BigInt(Math.abs(minor))
  const whole = absolute / 100n
  const fraction = String(absolute % 100n).padStart(2, '0')
  const signedWhole = minor < 0 ? -(whole === 0n ? 1n : whole) : whole
  const formatter = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    currencyDisplay: 'symbol',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  const groupedWhole = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(whole)
  let wroteInteger = false

  return formatter
    .formatToParts(signedWhole)
    .map((part) => {
      if (part.type === 'integer' || part.type === 'group') {
        if (wroteInteger) return ''
        wroteInteger = true
        return groupedWhole
      }
      if (part.type === 'fraction') return fraction
      return part.value
    })
    .join('')
}

export function minorToAmountInput(minor: number): string {
  const absolute = BigInt(Math.abs(minor))
  return `${absolute / 100n}.${String(absolute % 100n).padStart(2, '0')}`
}

export function settlementDirection(iouMinor: number): SettlementDirection {
  if (iouMinor > 0) return 'd-to-c'
  if (iouMinor < 0) return 'c-to-d'
  return 'settled'
}

export function buildSettlementRequest(input: SettlementInput): PresetTransactionRequest {
  const direction = settlementDirection(input.iouMinor)
  if (direction === 'settled') throw new Error('A settled balance cannot be settled again')

  return {
    id: input.id,
    date: input.date,
    description: input.description,
    preset: 'settlement',
    amountMinor: input.amountMinor,
    currency: input.currency,
    fromAccountId: direction === 'd-to-c' ? input.danielaAccountId : input.carlosAccountId,
    toAccountId: direction === 'd-to-c' ? input.carlosAccountId : input.danielaAccountId,
  }
}
