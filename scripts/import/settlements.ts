// The two one-off settlement worksheets to events: the paid items, never the calculations. A line
// may describe a payment that another tab also has, so none of them is ready before the matching.
import type { Workbook, Worksheet } from 'exceljs'
import type { Person } from '../../packages/shared/src/ledger.ts'
import { fundingAccountCode } from './accounts.ts'
import { eventIds, flagsIn, type ImportEvent } from './events.ts'
import { magnitude, sierraRows } from './iou.ts'
import { fold, parseSplitFormula } from './normalize.ts'
import { asText, cellValue, findSheet, noteDate, payerIn, type WrittenCheck } from './sheet.ts'

const repairTab = 'Saldo con Daniela 11-4-23'
const monthTab = 'Saldo con Daniela 10-3-23'

interface Line {
  row: number
  concept: string
  amount: unknown
  formula?: string | undefined
  note?: string | undefined
  payer?: Person | undefined
  responsible?: Person | undefined
  date?: string | undefined
  method?: string | undefined
  /** How much of the amount changes the debt: positive when Carlos paid. */
  iou?: { sign: 1 | -1; divisor: number } | undefined
  split?: ImportEvent['split']
  skip?: string | undefined
  reasons: string[]
}

const cellAt = (sheet: Worksheet, address: string) => {
  const cell = sheet.getCell(address)
  return { value: cellValue(cell), formula: cell.formula }
}
const textAt = (sheet: Worksheet, address: string) => asText(cellAt(sheet, address).value)

const notes = (sheet: Worksheet, row: number, columns: readonly string[]) =>
  columns
    .map((column) => textAt(sheet, `${column}${row}`))
    .filter(Boolean)
    .join(' · ') || undefined

/** Concept, amount, notes. A line `=B2/2` halves row 2 and is not a movement of its own. */
function repairLines(sheet: Worksheet): Line[] {
  const lines: Line[] = []
  for (let row = 1; row <= sheet.rowCount; row += 1) {
    const concept = textAt(sheet, `A${row}`)
    const amount = cellAt(sheet, `B${row}`)
    if (!concept && !asText(amount.value)) continue
    const note = notes(sheet, row, ['C', 'D'])
    lines.push({ row, concept, amount: amount.value, formula: amount.formula, note, reasons: [] })
  }

  const byRow = new Map(lines.map((line) => [line.row, line]))
  const divisors = new Map<number, number>()
  for (const line of lines) {
    const share = /^B(\d+)\/([1-9]\d*)$/.exec(line.formula ?? '')
    if (share && byRow.has(Number(share[1]))) {
      divisors.set(Number(share[1]), Number(share[2]))
      line.skip = 'calculation'
    }
    if (fold(line.concept) === 'diferencia') line.skip = 'calculation'
  }

  for (const line of lines) {
    if (line.skip) continue
    const divisor = divisors.get(line.row) ?? 1
    if (/por (?:charly|carlos) que le correspondian a daniela/.test(fold(line.concept))) {
      line.payer = 'C'
      line.responsible = 'D'
    } else {
      line.payer = payerIn(line.note ?? '')
      line.date = noteDate(line.note ?? '')
    }
    if (divisor > 1 && typeof line.amount === 'number') {
      line.split = { total: String(line.amount), divisor }
    }
    // Without a halving line, only a payment for her is known to count whole.
    if (line.payer && (divisor > 1 || line.responsible === 'D')) {
      line.iou = { sign: line.payer === 'C' ? 1 : -1, divisor }
    } else {
      line.reasons.push(line.payer ? 'no formula gives the share' : 'no known payer')
    }
  }
  return lines
}

/** Concept, what Carlos paid, what Daniela paid, what is her debt. */
function monthLines(sheet: Worksheet): Line[] {
  const header = ['A1', 'B1', 'C1', 'D1'].map((address) => fold(textAt(sheet, address)))
  if (header.join() !== 'concepto,yo,daniela,deuda') {
    throw new Error(`No header row in the ${monthTab} tab`)
  }

  const rows = Array.from({ length: Math.max(sheet.rowCount - 1, 0) }, (_, i) => i + 2)
  // `=+B7/2+D7`: the share of Carlos's payments that is her debt.
  let divisor: number | undefined
  for (const row of rows) {
    if (fold(textAt(sheet, `A${row}`)) !== 'deuda dani') continue
    const formula = cellAt(sheet, `B${row}`).formula ?? ''
    const found = /^\+?B\d+\/([1-9]\d*)\+D\d+$/.exec(formula)
    if (found) divisor = Number(found[1])
  }

  const lines: Line[] = []
  for (const row of rows) {
    const concept = textAt(sheet, `A${row}`)
    if (!concept) continue
    const [mine, hers, debt] = ['B', 'C', 'D'].map((column) => cellAt(sheet, `${column}${row}`))
    const line: Line = { row, concept, amount: undefined, reasons: [] }
    const label = fold(concept)

    if (label === 'total' || label === 'deuda dani') {
      Object.assign(line, { amount: mine!.value, formula: mine!.formula, skip: 'calculation' })
    } else if (label === 'diferencia') {
      const note = notes(sheet, row, ['C', 'H'])
      Object.assign(line, { amount: mine!.value, formula: mine!.formula, note })
      const said = textAt(sheet, `C${row}`)
      if (!fold(said).startsWith('transferido') || typeof mine!.value !== 'number') {
        line.skip = 'calculation'
      } else {
        // The difference is what she is still owed: positive means Carlos transferred it.
        line.payer = mine!.value < 0 ? 'D' : 'C'
        line.date = noteDate(said)
        line.method = said
        line.iou = { sign: 1, divisor: 1 }
      }
    } else if (typeof mine!.value === 'number') {
      Object.assign(line, { amount: mine!.value, formula: mine!.formula, payer: 'C' })
      if (divisor) {
        line.split = { total: String(mine!.value), divisor }
        line.iou = { sign: 1, divisor }
      } else {
        line.reasons.push('no formula gives the share')
      }
    } else if (typeof debt!.value === 'number') {
      Object.assign(line, { amount: debt!.value, formula: debt!.formula, responsible: 'D' })
      line.iou = { sign: 1, divisor: 1 }
    } else if (typeof hers!.value === 'number') {
      Object.assign(line, { amount: hers!.value, formula: hers!.formula, payer: 'D' })
      line.iou = { sign: -1, divisor: 1 }
      line.reasons.push('counted whole against her debt')
    }
    lines.push(line)
  }
  return lines
}

function toEvent(line: Line, cutoff: string): Omit<ImportEvent, 'id' | 'source'> {
  const formula = line.formula ?? ''
  const { parsed, rounded } = magnitude(line.amount, line.formula)
  const raw = Object.fromEntries(
    Object.entries({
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
    paidDate: line.date,
    amountMinor: parsed.status === 'ok' ? parsed.value : undefined,
    payer: line.payer,
    responsible: line.responsible,
    fundingAccountCode: line.payer && fundingAccountCode(line.payer, line.method ?? '', 'ARS'),
    split: line.split ?? parseSplitFormula(formula),
    sierraRows: sierraRows(formula),
    note: line.note,
    raw,
  }

  if (line.skip) return { ...event, status: 'skipped', reasons: [line.skip] }
  if (parsed.status === 'empty') return { ...event, status: 'skipped', reasons: ['no amount'] }
  if (line.date && line.date > cutoff) {
    return { ...event, status: 'skipped', reasons: ['dated after the cutoff'] }
  }

  const reasons = ['not matched with Sierra yet', ...line.reasons]
  if (!line.date) reasons.push('no date')
  if (parsed.status === 'invalid') reasons.push('unreadable amount')

  let iouMinor: number | undefined
  if (parsed.status === 'ok' && line.iou) {
    const share = Math.round(parsed.value / line.iou.divisor)
    if (share * line.iou.divisor !== parsed.value) event.flags.push('ROUNDED')
    const sheetSign = typeof line.amount === 'number' ? Math.sign(line.amount) : 1
    iouMinor = share * line.iou.sign * sheetSign
  }
  return { ...event, iouMinor, status: 'unresolved', reasons }
}

/** Each sheet's difference (in her favour) against its items, the transfer of it left out. */
function check(tab: string, sheet: Worksheet, events: readonly ImportEvent[]): WrittenCheck[] {
  let difference: ImportEvent | undefined
  for (const event of events) if (fold(event.concept) === 'diferencia') difference = event
  if (!difference) return []
  const written = cellValue(sheet.getCell(`B${difference.source.row}`))
  if (typeof written !== 'number') return []
  const items = events.filter((event) => event !== difference && event.status !== 'skipped')
  const eventsMinor = items.reduce((total, event) => total - (event.iouMinor ?? 0), 0)
  return [{ tab, label: 'Diferencia', writtenMinor: Math.round(written * 100), eventsMinor }]
}

export function readSettlements(workbook: Workbook, options: { cutoff: string }) {
  const nextId = eventIds()
  const tabs = [
    [repairTab, repairLines],
    [monthTab, monthLines],
  ] as const
  const events: ImportEvent[] = []
  const checks: WrittenCheck[] = []
  for (const [tab, read] of tabs) {
    const sheet = findSheet(workbook, tab)
    const found = read(sheet).map((line) => {
      const event = toEvent(line, options.cutoff)
      const id = nextId([tab, fold(event.concept), event.raw.amount])
      return { id, source: { tab, row: line.row }, ...event }
    })
    events.push(...found)
    checks.push(...check(tab, sheet, found))
  }
  return { events, checks }
}
