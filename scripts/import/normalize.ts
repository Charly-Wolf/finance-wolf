// Spreadsheet cell values to canonical ones. Anything doubtful is `invalid`, never guessed.
import { dateOnlySchema } from '../../packages/shared/src/transaction-schemas.ts'

export type Parsed<T> = { status: 'ok'; value: T } | { status: 'empty' } | { status: 'invalid' }

export interface SplitFormula {
  total: string
  divisor: number
}

const empty = { status: 'empty' } as const
const invalid = { status: 'invalid' } as const
const ok = <T>(value: T) => ({ status: 'ok', value }) as const

const isBlank = (value: unknown) =>
  value === null || value === undefined || (typeof value === 'string' && value.trim() === '')

/** Lower case without accents or repeated spaces, for matching sheet text. */
export function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/** A positive amount in minor units. Text must be written the Argentine way: `1.234,56`. */
export function parseAmount(value: unknown): Parsed<number> {
  if (isBlank(value)) return empty
  let minor: number
  if (typeof value === 'number') {
    minor = Math.round(value * 100)
    // Only float noise is forgiven: a third decimal is a real fraction of a centavo.
    if (Math.abs(value * 100 - minor) > 1e-6) return invalid
  } else if (typeof value === 'string') {
    const match = /^\$?\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/.exec(value.trim())
    if (!match) return invalid
    const [, units = '', cents = ''] = match
    minor = Number(units.replaceAll('.', '')) * 100 + Number(cents.padEnd(2, '0'))
  } else {
    return invalid
  }
  return Number.isSafeInteger(minor) && minor > 0 ? ok(minor) : invalid
}

/** A date cell as `YYYY-MM-DD`. exceljs reads it as UTC midnight, so only UTC parts are used. */
export function parseDate(value: unknown): Parsed<string> {
  if (isBlank(value)) return empty
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) return invalid
  const date = [
    String(value.getUTCFullYear()).padStart(4, '0'),
    String(value.getUTCMonth() + 1).padStart(2, '0'),
    String(value.getUTCDate()).padStart(2, '0'),
  ].join('-')
  return dateOnlySchema.safeParse(date).success ? ok(date) : invalid
}

const months = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
]

const fullYear = (year: string) => (year.length === 2 ? `20${year}` : year)

/** `YYYY-MM`, or `YYYY` for annual items. */
export function parsePeriod(value: unknown): Parsed<string> {
  if (isBlank(value)) return empty
  if (typeof value === 'number') {
    return Number.isInteger(value) && value >= 2000 && value < 2100 ? ok(String(value)) : invalid
  }
  if (typeof value !== 'string') return invalid
  const text = fold(value).replace('setiembre', 'septiembre')

  const annual = /^(?:anual (\d{2}|20\d{2})|(20\d{2}))$/.exec(text)
  if (annual) return ok(fullYear(annual[1] ?? annual[2] ?? ''))

  const monthly = /^([a-z]+) (\d{2}|20\d{2})$/.exec(text)
  const month = months.indexOf(monthly?.[1] ?? '') + 1
  if (!monthly || month === 0) return invalid
  return ok(`${fullYear(monthly[2] ?? '')}-${String(month).padStart(2, '0')}`)
}

/** `=39400/3`: the sheet keeps one share of a bill, so the total is only in the formula. */
export function parseSplitFormula(formula: unknown): SplitFormula | undefined {
  if (typeof formula !== 'string') return undefined
  const match = /^=?\s*(\d+(?:\.\d+)?)\s*\/\s*([1-9]\d*)$/.exec(formula.trim())
  if (!match) return undefined
  return { total: match[1] ?? '', divisor: Number(match[2]) }
}
