// The arrears tab to events: one paid bill per row, with principal and interest. A total line says
// who paid the rows it adds up. Nobody has said who owes them, so there is no IOU change.
import type { Workbook, Worksheet } from 'exceljs'
import { fundingAccountCode } from './accounts.ts'
import { eventIds, flagsIn, type ImportEvent } from './events.ts'
import { magnitude } from './iou.ts'
import { fold, parseDate } from './normalize.ts'
import { asText, cellValue, findSheet, noteDate, payerIn, type WrittenCheck } from './sheet.ts'

const tabName = 'Deudas ABL Sierra'
const headers = ['concepto', 'vencimiento', 'monto', 'inter', 'subtotal']

const textAt = (sheet: Worksheet, address: string) => asText(cellValue(sheet.getCell(address)))

function findHeader(sheet: Worksheet): number {
  for (let row = 1; row <= sheet.rowCount; row += 1) {
    const titles = ['A', 'B', 'C', 'D', 'E'].map((c) => fold(textAt(sheet, `${c}${row}`)))
    if (headers.every((header, i) => titles[i]!.startsWith(header))) return row
  }
  throw new Error(`No header row in the ${tabName} tab`)
}

/** Item row to the payment note of the total that adds it (`=+E2+E4` or `SUM(E2:E4)` in column E). */
function payments(sheet: Worksheet): Map<number, string> {
  const paid = new Map<number, string>()
  for (let row = 1; row <= sheet.rowCount; row += 1) {
    const note = textAt(sheet, `G${row}`)
    if (!note) continue
    const formula = sheet.getCell(`E${row}`).formula ?? ''
    for (const [, from, to] of formula.matchAll(/E(\d+)(?::E(\d+))?/g)) {
      for (let item = Number(from); item <= Number(to ?? from); item += 1) paid.set(item, note)
    }
  }
  return paid
}

/** Centavos of a principal or interest cell; zero is a valid one. */
function part(sheet: Worksheet, address: string) {
  const cell = sheet.getCell(address)
  const value = cellValue(cell)
  if (value === 0) return { minor: 0, rounded: false }
  const { parsed, rounded } = magnitude(value, cell.formula)
  const negative = typeof value === 'number' && value < 0
  return { minor: parsed.status === 'ok' && !negative ? parsed.value : undefined, rounded }
}

function toEvent(
  sheet: Worksheet,
  row: number,
  note: string | undefined,
  cutoff: string,
): Omit<ImportEvent, 'id' | 'source'> {
  const concept = textAt(sheet, `A${row}`)
  const due = parseDate(cellValue(sheet.getCell(`B${row}`)))
  const principal = part(sheet, `C${row}`)
  const interest = part(sheet, `D${row}`)
  const paidDate = noteDate(note ?? '')
  const payer = payerIn(note ?? '')
  const raw = Object.fromEntries(
    Object.entries({
      concept,
      due: textAt(sheet, `B${row}`),
      principal: textAt(sheet, `C${row}`),
      interest: textAt(sheet, `D${row}`),
      note: note ?? '',
    }).filter(([, text]) => text),
  )
  const amountMinor =
    principal.minor !== undefined && interest.minor !== undefined
      ? principal.minor + interest.minor
      : undefined
  const event = {
    concept,
    currency: 'ARS' as const,
    flags: [
      ...flagsIn([concept, note]),
      ...(principal.rounded || interest.rounded ? ['ROUNDED'] : []),
    ],
    dueDate: due.status === 'ok' ? due.value : undefined,
    paidDate,
    principalMinor: principal.minor,
    interestMinor: interest.minor,
    amountMinor,
    payer,
    // Only the municipal charge has a known account; the health levy is for the owner to place.
    expenseAccountCode: fold(concept).startsWith('abl') ? 'P:Sierra:Muni' : undefined,
    fundingAccountCode: payer && fundingAccountCode(payer, note ?? '', 'ARS'),
    note,
    raw,
  }

  if (paidDate && paidDate > cutoff) {
    return { ...event, status: 'skipped', reasons: ['paid after the cutoff'] }
  }
  const reasons = ['no allocation rule for arrears', 'not matched with Sierra yet']
  if (amountMinor === undefined) reasons.push('unreadable amount')
  if (due.status !== 'ok') reasons.push('unreadable due date')
  if (!paidDate) reasons.push('no paid date')
  if (!payer) reasons.push('no known payer')
  return { ...event, status: 'unresolved', reasons }
}

export function readArrears(workbook: Workbook, options: { cutoff: string }) {
  const sheet = findSheet(workbook, tabName)
  const paid = payments(sheet)
  const nextId = eventIds()
  const events: ImportEvent[] = []
  for (let row = findHeader(sheet) + 1; row <= sheet.rowCount; row += 1) {
    // Totals have no concept.
    if (!textAt(sheet, `A${row}`)) continue
    const event = toEvent(sheet, row, paid.get(row), options.cutoff)
    const id = nextId([tabName, fold(event.concept), event.raw.due, event.amountMinor])
    events.push({ id, source: { tab: tabName, row }, ...event })
  }

  const checks: WrittenCheck[] = []
  for (let row = 1; row <= sheet.rowCount; row += 1) {
    const written = cellValue(sheet.getCell(`E${row}`))
    if (fold(textAt(sheet, `C${row}`)) !== 'total' || typeof written !== 'number') continue
    const eventsMinor = events.reduce((total, event) => total + (event.amountMinor ?? 0), 0)
    const writtenMinor = Math.round(written * 100)
    checks.push({ tab: tabName, label: 'TOTAL', writtenMinor, eventsMinor })
  }
  return { events, checks }
}
