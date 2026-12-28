// Carlos's monthly checklist to events: one bill per concept and month. The tab does not say who
// paid, so no row is ready.
import type { Workbook, Worksheet } from 'exceljs'
import { eventIds, flagsIn, type ImportEvent } from './events.ts'
import { fold, parseAmount, parseDate } from './normalize.ts'
import { asText, cellValue, findSheet } from './sheet.ts'

const tabName = 'Carlos'

const expenseAccounts = new Map([
  ['monotributo', 'C:Tax:Monotributo'],
  ['municipal ezeiza', 'C:Ezeiza:Municipal'],
  ['arba ezeiza', 'C:ARBA'],
])

const valueAt = (sheet: Worksheet, row: number, column: number) =>
  cellValue(sheet.getRow(row).getCell(column))

/** The row of `$` and `Pagado` pairs, and the amount column of each month. */
function findHeader(sheet: Worksheet): { row: number; columns: number[] } {
  for (let row = 2; row <= sheet.rowCount; row += 1) {
    const titles = Array.from({ length: sheet.columnCount }, (_, i) =>
      fold(asText(valueAt(sheet, row, i + 1))),
    )
    const columns = titles.flatMap((title, i) =>
      title === '$' && titles[i + 1] === 'pagado' ? [i + 1] : [],
    )
    if (columns.length === 0) continue
    // A title outside a pair would silently drop a month.
    const paired = new Set(columns.flatMap((column) => [column, column + 1]))
    if (titles.every((title, i) => !title || paired.has(i + 1))) return { row, columns }
  }
  throw new Error(`No header row in the ${tabName} tab`)
}

function toEvent(
  sheet: Worksheet,
  row: number,
  column: number,
  monthRow: number,
  cutoff: string,
): Omit<ImportEvent, 'id' | 'source'> {
  const concept = asText(valueAt(sheet, row, 1))
  const month = parseDate(valueAt(sheet, monthRow, column))
  const value = valueAt(sheet, row, column)
  const amount = parseAmount(value)
  const paid = parseDate(valueAt(sheet, row, column + 1))
  const expenseAccountCode = expenseAccounts.get(fold(concept))
  const raw = Object.fromEntries(
    Object.entries({
      concept,
      period: asText(valueAt(sheet, monthRow, column)),
      amount: asText(value),
      paid: asText(valueAt(sheet, row, column + 1)),
    }).filter(([, text]) => text),
  )
  const event = {
    concept,
    currency: 'ARS' as const,
    flags: flagsIn(Object.values(raw)),
    period: month.status === 'ok' ? month.value.slice(0, 7) : undefined,
    paidDate: paid.status === 'ok' ? paid.value : undefined,
    amountMinor: amount.status === 'ok' ? amount.value : undefined,
    responsible: 'C' as const,
    expenseAccountCode,
    raw,
  }

  if (amount.status === 'empty') return { ...event, status: 'skipped', reasons: ['no amount'] }
  if (paid.status === 'ok' && paid.value > cutoff) {
    return { ...event, status: 'skipped', reasons: ['paid after the cutoff'] }
  }

  const reasons: string[] = []
  if (!expenseAccountCode) reasons.push('unknown concept')
  if (month.status !== 'ok') reasons.push('unreadable period')
  if (amount.status === 'invalid') reasons.push('unreadable amount')
  if (paid.status === 'empty') reasons.push('no paid date')
  if (paid.status === 'invalid') reasons.push('unreadable paid date')
  reasons.push('no known payer')
  return { ...event, status: 'unresolved', reasons }
}

export function readCarlos(workbook: Workbook, options: { cutoff: string }): ImportEvent[] {
  const sheet = findSheet(workbook, tabName)
  const header = findHeader(sheet)
  const nextId = eventIds()
  const events: ImportEvent[] = []
  for (let row = header.row + 1; row <= sheet.rowCount; row += 1) {
    if (!asText(valueAt(sheet, row, 1))) continue
    for (const column of header.columns) {
      const event = toEvent(sheet, row, column, header.row - 1, options.cutoff)
      const id = nextId([
        tabName,
        fold(event.concept),
        event.period ?? fold(event.raw.period ?? ''),
        event.amountMinor ?? fold(event.raw.amount ?? ''),
      ])
      events.push({ id, source: { tab: tabName, row }, ...event })
    }
  }
  return events
}
