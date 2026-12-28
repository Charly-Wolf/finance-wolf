// The two IOU ledger tabs to events. A line may describe a payment that Sierra also has, so none
// of them is ready before the matching.
import type { Workbook, Worksheet } from 'exceljs'
import { eventIds, flagsIn, type ImportEvent } from './events.ts'
import { fold, parseAmount, parseDate, parseSplitFormula } from './normalize.ts'
import { asText, cellValue, findSheet } from './sheet.ts'

const currentTab = 'Saldo Daniela'
const oldTab = 'Saldo con Daniela VIEJO'

interface Line {
  row: number
  date: unknown
  concept: string
  amount: unknown
  formula?: string | undefined
  note?: string | undefined
  /** Set on lines that are not movements. */
  skip?: string | undefined
  /** What the amount is multiplied by to get the IOU change. */
  direction?: 1 | -1 | undefined
  reasons: string[]
}

function readCells(sheet: Worksheet, row: number, column: number) {
  const cell = sheet.getRow(row).getCell(column)
  return { value: cellValue(cell), formula: cell.formula }
}

/** Date, concept, unnamed column, amount. A negative amount means Carlos paid. */
function currentLines(sheet: Worksheet): Line[] {
  const titles = (row: number) =>
    [1, 2, 4].map((column) => fold(asText(readCells(sheet, row, column).value)))
  let header = 0
  for (let row = 1; row <= sheet.rowCount && !header; row += 1) {
    const [date, concept, amount] = titles(row)
    if (date === 'fecha' && concept === 'concepto' && amount?.startsWith('pagos')) header = row
  }
  if (!header) throw new Error(`No header row in the ${currentTab} tab`)

  const lines: Line[] = []
  for (let row = header + 1; row <= sheet.rowCount; row += 1) {
    const date = readCells(sheet, row, 1).value
    const concept = asText(readCells(sheet, row, 2).value)
    const extra = asText(readCells(sheet, row, 3).value)
    const amount = readCells(sheet, row, 4)
    if (!asText(date) && !concept && !extra && !asText(amount.value)) continue
    lines.push({
      row,
      date,
      concept,
      amount: amount.value,
      formula: amount.formula,
      direction: -1,
      reasons: extra ? ['unexpected value in column C'] : [],
    })
  }
  return lines
}

/** The terms of `C4+C6-C8` or `SUM(C39:C46)`, or none for any other formula. */
function balanceTerms(formula: string): { row: number; sign: 1 | -1 }[] {
  const sum = /^SUM\(C(\d+):C(\d+)\)$/.exec(formula)
  if (sum) {
    const [, from, to] = sum.map(Number) as [number, number, number]
    return Array.from({ length: to - from + 1 }, (_, i) => ({ row: from + i, sign: 1 }))
  }
  if (!/^C\d+(?:[+-]C\d+)*$/.test(formula)) return []
  return [...formula.matchAll(/([+-]?)C(\d+)/g)].map(([, operator, row]) => ({
    row: Number(row),
    sign: operator === '-' ? -1 : 1,
  }))
}

/**
 * No header: date, concept, amount, note. The sign of an amount does not say who paid; how the
 * next "Saldo a favor" line uses it does. That running balance is positive in Daniela's favour.
 */
function oldLines(sheet: Worksheet): Line[] {
  const lines: Line[] = []
  for (let row = 1; row <= sheet.rowCount; row += 1) {
    const date = readCells(sheet, row, 1).value
    const concept = asText(readCells(sheet, row, 2).value)
    const amount = readCells(sheet, row, 3)
    const note = asText(readCells(sheet, row, 4).value)
    const isBalance = fold(concept).startsWith('saldo a favor')
    // Side columns hold scratch figures; only a line with an amount or a concept counts.
    if (!concept && !asText(amount.value)) continue
    lines.push({
      row,
      date,
      concept,
      amount: amount.value,
      formula: amount.formula,
      note: note || undefined,
      skip: isBalance ? 'balance line' : undefined,
      reasons: [],
    })
  }

  const byRow = new Map(lines.map((line) => [line.row, line]))
  const signs = new Map<number, Set<1 | -1>>()
  for (const line of lines) {
    if (!line.skip || !line.formula) continue
    for (const term of balanceTerms(line.formula)) {
      signs.set(term.row, (signs.get(term.row) ?? new Set()).add(term.sign))
    }
  }

  // `=C2/2` books a share of row 2: row 2 is its total, not a second movement.
  for (const line of lines) {
    const share = /^C(\d+)\/\d+$/.exec(line.formula ?? '')
    const total = share && byRow.get(Number(share[1]))
    if (!total) continue
    // A balance line that also uses the total makes it a movement of its own, for the owner.
    if (signs.has(total.row)) total.reasons.push(`also divided in row ${line.row}`)
    else total.skip = `total divided in row ${line.row}`
    line.concept ||= total.concept
    if (!asText(line.date)) line.date = total.date
  }

  for (const line of lines) {
    if (line.skip) continue
    const found = [...(signs.get(line.row) ?? [])]
    const [sign] = found
    if (found.length === 1 && sign) line.direction = sign === 1 ? -1 : 1
    else line.reasons.push('no balance line gives the direction')
  }
  return lines
}

/** The amount's size in centavos. Only a formula may leave a fraction of one, which is rounded. */
export function magnitude(amount: unknown, formula: string | undefined) {
  if (typeof amount !== 'number') return { parsed: parseAmount(amount), rounded: false }
  if (amount === 0) return { parsed: { status: 'empty' } as const, rounded: false }
  const exact = parseAmount(Math.abs(amount))
  if (exact.status === 'ok' || !formula) return { parsed: exact, rounded: false }
  const rounded = Math.round(Math.abs(amount) * 100) / 100
  if (rounded === 0) return { parsed: { status: 'empty' } as const, rounded: false }
  return { parsed: parseAmount(rounded), rounded: true }
}

export function sierraRows(formula: string): number[] | undefined {
  const references = formula.matchAll(/'?Sierra'?!\$?[A-Z]+\$?(\d+)(?::\$?[A-Z]+\$?(\d+))?/g)
  const rows = [...references].flatMap(([, from, to]) =>
    Array.from({ length: Number(to ?? from) - Number(from) + 1 }, (_, i) => Number(from) + i),
  )
  return rows.length > 0 ? rows : undefined
}

function toEvent(line: Line, cutoff: string): Omit<ImportEvent, 'id' | 'source'> {
  const date = parseDate(line.date)
  const formula = line.formula ?? ''
  const { parsed, rounded } = magnitude(line.amount, line.formula)
  const raw = Object.fromEntries(
    Object.entries({
      date: asText(line.date),
      concept: line.concept,
      amount: asText(line.amount),
      formula,
      note: line.note ?? '',
    }).filter(([, text]) => text),
  )
  const event = {
    concept: line.concept,
    currency: 'ARS' as const,
    flags: [...flagsIn([line.concept, line.note]), ...(rounded ? ['ROUNDED'] : [])],
    paidDate: date.status === 'ok' ? date.value : undefined,
    amountMinor: parsed.status === 'ok' ? parsed.value : undefined,
    split: parseSplitFormula(formula.replace(/^-/, '')),
    sierraRows: sierraRows(formula),
    note: line.note,
    raw,
  }

  if (line.skip) return { ...event, status: 'skipped', reasons: [line.skip] }
  if (parsed.status === 'empty') return { ...event, status: 'skipped', reasons: ['no amount'] }
  if (date.status === 'ok' && date.value > cutoff) {
    return { ...event, status: 'skipped', reasons: ['dated after the cutoff'] }
  }

  const reasons = ['not matched with Sierra yet', ...line.reasons]
  if (date.status === 'empty') reasons.push('no date')
  if (date.status === 'invalid') reasons.push('unreadable date')
  if (parsed.status === 'invalid') reasons.push('unreadable amount')

  const sheetSign = typeof line.amount === 'number' ? Math.sign(line.amount) : 1
  const iouMinor =
    parsed.status === 'ok' && line.direction ? parsed.value * sheetSign * line.direction : undefined
  return { ...event, iouMinor, status: 'unresolved', reasons }
}

export function readIou(workbook: Workbook, options: { cutoff: string }): ImportEvent[] {
  const nextId = eventIds()
  const tabs = [
    [currentTab, currentLines],
    [oldTab, oldLines],
  ] as const
  return tabs.flatMap(([tab, read]) =>
    read(findSheet(workbook, tab)).map((line) => {
      const event = toEvent(line, options.cutoff)
      // Only what the row itself says: the direction and the cutoff must not rename it.
      const id = nextId([tab, event.raw.date, fold(event.concept), event.raw.amount])
      return { id, source: { tab, row: line.row }, ...event }
    }),
  )
}
