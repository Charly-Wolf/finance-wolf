// Cell reading shared by the tab readers.
import type { Cell, Workbook, Worksheet } from 'exceljs'
import type { Person } from '../../packages/shared/src/ledger.ts'
import { dateOnlySchema } from '../../packages/shared/src/transaction-schemas.ts'
import { fold, parseDate } from './normalize.ts'

/** A total the sheet writes, to compare with what was read. */
export interface WrittenCheck {
  tab: string
  label: string
  writtenMinor: number
  eventsMinor: number
}

/** Who a payment note says paid. */
export function payerIn(text: string): Person | undefined {
  const name = /pagad[oa]s? por (daniela|charly|carlos)/.exec(fold(text))?.[1]
  if (!name) return undefined
  return name === 'daniela' ? 'D' : 'C'
}

/** A complete day-first date inside a note (`16/03/23`, `9-3-2023`), never a partial one. */
export function noteDate(text: string): string | undefined {
  const found = /(?<![\d/-])(\d{1,2})([/-])(\d{1,2})\2(\d{2}|20\d{2})(?![\d/-])/.exec(text)
  if (!found) return undefined
  const [, day = '', , month = '', year = ''] = found
  const date = [
    year.length === 2 ? `20${year}` : year,
    month.padStart(2, '0'),
    day.padStart(2, '0'),
  ]
  const parsed = dateOnlySchema.safeParse(date.join('-'))
  return parsed.success ? parsed.data : undefined
}

function plainValue(value: unknown): unknown {
  if (typeof value !== 'object' || value === null || value instanceof Date) return value
  if ('richText' in value) {
    return (value.richText as { text: string }[]).map((part) => part.text).join('')
  }
  if ('text' in value) return plainValue(value.text)
  if ('error' in value) return value.error
  return value
}

/** A formula counts as its cached result; without one it stays unreadable text, not empty. */
export function cellValue(cell: Cell): unknown {
  return cell.formula ? plainValue(cell.result ?? `=${cell.formula}`) : plainValue(cell.value)
}

export function asText(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (value instanceof Date) {
    const parsed = parseDate(value)
    return parsed.status === 'ok' ? parsed.value : ''
  }
  return String(value).trim()
}

export function findSheet(workbook: Workbook, name: string): Worksheet {
  const sheet = workbook.worksheets.find((candidate) => fold(candidate.name) === fold(name))
  if (!sheet) throw new Error(`The workbook has no ${name} tab`)
  return sheet
}
