// Cell reading shared by the tab readers.
import type { Cell, Workbook, Worksheet } from 'exceljs'
import { fold, parseDate } from './normalize.ts'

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
