import type { Currency } from '@finance-wolf/shared'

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

/** Money as the app shows it. */
export function formatMoney(minor: number, currency: Currency): string {
  return formatMoneyMinor(minor, currency, 'es-AR')
}

/** Pesos per dollar, from a stored decimal string, keeping every decimal it has. */
export function formatRate(rate: string): string {
  const [whole = '0', fraction = ''] = rate.split('.')
  const grouped = new Intl.NumberFormat('es-AR').format(BigInt(whole))
  return `$\u00a0${grouped},${fraction.padEnd(2, '0')}`
}

export function minorToAmountInput(minor: number): string {
  const absolute = BigInt(Math.abs(minor))
  return `${absolute / 100n}.${String(absolute % 100n).padStart(2, '0')}`
}

export function parseAmountMinor(value: string): number | undefined {
  const match = /^(0|[1-9]\d*)(?:[.,](\d{1,2}))?$/.exec(value.trim())
  if (!match) return undefined

  const wholeText = match[1]
  if (!wholeText) return undefined
  const whole = BigInt(wholeText)
  const fraction = match[2]?.padEnd(2, '0') ?? '00'
  const minor = whole * 100n + BigInt(fraction)
  if (minor <= 0n || minor > BigInt(Number.MAX_SAFE_INTEGER)) return undefined
  return Number(minor)
}
