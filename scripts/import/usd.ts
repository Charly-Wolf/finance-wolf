// The dollar block of the shared-income tab to events: one purchase per row. It has no pesos, so
// no row is ready.
import type { Workbook, Worksheet } from 'exceljs'
import { eventIds, flagsIn, type ImportEvent } from './events.ts'
import { fold, parseDate } from './normalize.ts'
import { magnitude } from './iou.ts'
import { asText, cellValue, findSheet, type WrittenCheck } from './sheet.ts'

const tabName = 'Ingresos en común'
const blockTitle = 'USD Carlos'
const headers = ['fecha', 'concepto', 'suma', 'resta', 'saldo']

const cellAt = (sheet: Worksheet, row: number, column: number) => sheet.getRow(row).getCell(column)
const textAt = (sheet: Worksheet, row: number, column: number) =>
  asText(cellValue(cellAt(sheet, row, column)))

/** The first column and header row of the block under its title. */
function findBlock(sheet: Worksheet): { row: number; column: number } {
  for (let row = 1; row < sheet.rowCount; row += 1) {
    for (let column = 1; column <= sheet.columnCount; column += 1) {
      if (fold(textAt(sheet, row, column)) !== fold(blockTitle)) continue
      const titled = headers.every((h, i) => fold(textAt(sheet, row + 1, column + i)) === h)
      if (titled) return { row: row + 1, column }
    }
  }
  throw new Error(`No ${blockTitle} block in the ${tabName} tab`)
}

/** Centavos of a `Suma` or `Resta` cell. */
function movement(sheet: Worksheet, row: number, column: number) {
  const cell = cellAt(sheet, row, column)
  return magnitude(cellValue(cell), cell.formula)
}

function toEvent(
  sheet: Worksheet,
  row: number,
  first: number,
  cutoff: string,
): Omit<ImportEvent, 'id' | 'source'> & { signedMinor: number } {
  const date = parseDate(cellValue(cellAt(sheet, row, first)))
  const concept = textAt(sheet, row, first + 1)
  const added = movement(sheet, row, first + 2)
  const taken = movement(sheet, row, first + 3)
  const note = textAt(sheet, row, first + 5)
  const withdrawal = taken.parsed.status !== 'empty'
  const unreadable = added.parsed.status === 'invalid' || taken.parsed.status === 'invalid'
  const addedMinor = added.parsed.status === 'ok' ? added.parsed.value : 0
  const takenMinor = taken.parsed.status === 'ok' ? taken.parsed.value : 0
  const amountMinor = unreadable ? undefined : (withdrawal ? takenMinor : addedMinor) || undefined
  const raw = Object.fromEntries(
    Object.entries({
      date: textAt(sheet, row, first),
      concept,
      amount: textAt(sheet, row, first + 2),
      withdrawn: textAt(sheet, row, first + 3),
      note,
    }).filter(([, text]) => text),
  )
  const event = {
    ...(withdrawal ? {} : { kind: 'usd-purchase' as const }),
    concept,
    currency: 'USD' as const,
    flags: [...flagsIn([concept, note]), ...(added.rounded || taken.rounded ? ['ROUNDED'] : [])],
    paidDate: date.status === 'ok' ? date.value : undefined,
    amountMinor,
    note: note || undefined,
    raw,
    signedMinor: addedMinor - takenMinor,
  }

  if (date.status === 'ok' && date.value > cutoff) {
    return { ...event, status: 'skipped', reasons: ['dated after the cutoff'] }
  }
  const reasons = withdrawal
    ? ['money taken out, not a purchase']
    : ['no pesos paid for the dollars']
  reasons.push('owner of the dollars not confirmed')
  if (date.status === 'empty') reasons.push('no date')
  if (date.status === 'invalid') reasons.push('unreadable date')
  if (amountMinor === undefined) reasons.push('unreadable amount')
  return { ...event, status: 'unresolved', reasons }
}

export function readUsd(workbook: Workbook, options: { cutoff: string }) {
  const sheet = findSheet(workbook, tabName)
  const block = findBlock(sheet)
  const nextId = eventIds()
  const events: ImportEvent[] = []
  let eventsMinor = 0
  let written: unknown
  for (let row = block.row + 1; row <= sheet.rowCount; row += 1) {
    // Below the last movement the balance formula is only copied down.
    if ([0, 1, 2, 3].every((i) => !textAt(sheet, row, block.column + i))) continue
    const { signedMinor, ...event } = toEvent(sheet, row, block.column, options.cutoff)
    const id = nextId([tabName, event.raw.date, fold(event.concept), event.amountMinor])
    events.push({ id, source: { tab: tabName, row }, ...event })
    eventsMinor += signedMinor
    written = cellValue(cellAt(sheet, row, block.column + 4))
  }

  const checks: WrittenCheck[] = []
  if (typeof written === 'number') {
    const writtenMinor = Math.round(written * 100)
    checks.push({ tab: tabName, label: 'USD balance', writtenMinor, eventsMinor })
  }
  return { events, checks }
}
