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
      // A bare "$" reads as dollars from abroad.
      if (part.type === 'currency' && currency === 'ARS') return 'AR$'
      return part.value
    })
    .join('')
}

/** Money as the app shows it. */
export function formatMoney(minor: number, currency: Currency): string {
  return formatMoneyMinor(minor, currency, 'es-AR')
}

/** The currency as `formatMoney` writes it, with dots where the figure goes. */
export function maskedMoney(currency: Currency): string {
  return formatMoney(0, currency).replace(/[\d.,]+/, '••••')
}

/** Pesos per dollar, from a stored decimal string, keeping every decimal it has. */
export function formatRate(rate: string): string {
  const [whole = '0', fraction = ''] = rate.split('.')
  const grouped = new Intl.NumberFormat('es-AR').format(BigInt(whole))
  return `AR$\u00a0${grouped},${fraction.padEnd(2, '0')}`
}

/**
 * Typed digits with thousands dots, keeping the comma and cents as they are;
 * undefined when the text is not an amount being typed.
 */
export function groupAmount(text: string): string | undefined {
  const match = /^(|0|[1-9]\d*)(,\d{0,2})?$/.exec(text)
  if (!match) return undefined
  const [, whole = '', cents = ''] = match
  return whole.replace(/\B(?=(\d{3})+$)/g, '.') + cents
}

export function minorToAmountInput(minor: number): string {
  const absolute = BigInt(Math.abs(minor))
  const whole = String(absolute / 100n).replace(/\B(?=(\d{3})+$)/g, '.')
  return `${whole},${String(absolute % 100n).padStart(2, '0')}`
}

/** Reads `1.234.567,89`, or plain digits with a comma or a dot for the cents. */
export function parseAmountMinor(value: string): number | undefined {
  const text = value.trim()
  // Grouping dots take three digits and cents at most two, so the two cannot be confused.
  const grouped = /^[1-9]\d{0,2}(\.\d{3})+(,\d{1,2})?$/.test(text)
  const match = /^(0|[1-9]\d*)(?:[.,](\d{1,2}))?$/.exec(grouped ? text.replaceAll('.', '') : text)
  if (!match) return undefined

  const wholeText = match[1]
  if (!wholeText) return undefined
  const whole = BigInt(wholeText)
  const fraction = match[2]?.padEnd(2, '0') ?? '00'
  const minor = whole * 100n + BigInt(fraction)
  if (minor <= 0n || minor > BigInt(Number.MAX_SAFE_INTEGER)) return undefined
  return Number(minor)
}

/** An account's balance, which unlike an amount can be zero; blank is zero too. */
export function parseBalanceMinor(text: string): number | undefined {
  if (/^\s*(0([.,]0{1,2})?)?\s*$/.test(text)) return 0
  return parseAmountMinor(text)
}
