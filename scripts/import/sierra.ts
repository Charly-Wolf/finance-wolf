// The Sierra tab to canonical events. Only the header row and the mapped columns below it are
// output: the block above holds logins.
import type { Workbook, Worksheet } from 'exceljs'
import { conceptRule, fundingAccountCode, personFrom } from './accounts.ts'
import { eventIds, flagsIn, type ImportEvent } from './events.ts'
import { fold, parseAmount, parseDate, parsePeriod, parseSplitFormula } from './normalize.ts'
import { asText, cellValue, findSheet } from './sheet.ts'

const tabName = 'Sierra'

const columns = {
  concept: 'Concepto',
  period: 'Mes',
  due: 'Vencimiento',
  responsible: 'A quien le toca',
  payer: 'Quién pagó',
  amount: 'Monto',
  method: 'Medio de pago',
  paid: 'Fecha Pago',
  note: 'Comentario',
} as const

type Field = keyof typeof columns
const fields = Object.keys(columns) as Field[]

function findHeader(sheet: Worksheet): { row: number; column: Record<Field, number> } {
  let closest: string[] = Object.values(columns)
  for (let row = 1; row <= sheet.rowCount; row += 1) {
    const found = new Map<string, number>()
    sheet.getRow(row).eachCell((cell, column) => {
      const title = fold(asText(cellValue(cell)))
      if (!found.has(title)) found.set(title, column)
    })
    const missing = Object.values(columns).filter((title) => !found.has(fold(title)))
    if (missing.length === 0) {
      const column = Object.fromEntries(
        fields.map((field) => [field, found.get(fold(columns[field]))]),
      ) as Record<Field, number>
      return { row, column }
    }
    if (missing.length < closest.length) closest = missing
  }
  throw new Error(`No header row in the ${tabName} tab; missing columns: ${closest.join(', ')}`)
}

type Row = Record<Field, { value: unknown; text: string; formula?: string | undefined }>

function toEvent(row: Row, cutoff: string): Omit<ImportEvent, 'id' | 'source'> {
  const concept = row.concept.text
  const rule = conceptRule(concept)
  const amount = parseAmount(row.amount.value)
  const period = parsePeriod(row.period.value)
  const due = parseDate(row.due.value)
  const paid = parseDate(row.paid.value)
  const responsible = personFrom(row.responsible.text)
  const payer = personFrom(row.payer.text)
  const isPaid = Boolean(row.paid.text || row.payer.text || row.method.text)

  const raw = Object.fromEntries(
    fields.flatMap((field) => (row[field].text ? [[field, row[field].text]] : [])),
  )
  const event = {
    concept,
    currency: rule.currency,
    flags: flagsIn(Object.values(raw)),
    period: period.status === 'ok' ? period.value : undefined,
    dueDate: due.status === 'ok' ? due.value : undefined,
    paidDate: paid.status === 'ok' ? paid.value : undefined,
    amountMinor: amount.status === 'ok' ? amount.value : undefined,
    responsible,
    payer,
    expenseAccountCode: rule.expenseAccountCode,
    fundingAccountCode:
      isPaid && payer ? fundingAccountCode(payer, row.method.text, rule.currency) : undefined,
    split: parseSplitFormula(row.amount.formula),
    note: row.note.text ? String(row.note.value) : undefined,
    raw,
  }

  if (amount.status === 'empty') return { ...event, status: 'skipped', reasons: ['no amount'] }
  if (paid.status === 'ok' && paid.value > cutoff) {
    return { ...event, status: 'skipped', reasons: ['paid after the cutoff'] }
  }

  const reasons: string[] = []
  if (rule.problem) reasons.push(rule.problem)
  if (amount.status === 'invalid') reasons.push('unreadable amount')
  if (period.status !== 'ok') reasons.push('unreadable period')
  if (due.status === 'invalid') reasons.push('unreadable due date')
  if (!rule.problem && !responsible) reasons.push('no known responsible')
  if (isPaid) {
    if (paid.status === 'invalid') reasons.push('unreadable paid date')
    if (paid.status === 'empty') reasons.push('no paid date')
    if (!payer) reasons.push('no known payer')
  }
  const status = reasons.length > 0 ? 'unresolved' : isPaid ? 'ready' : 'open'
  return { ...event, status, reasons }
}

export function readSierra(workbook: Workbook, options: { cutoff: string }): ImportEvent[] {
  const sheet = findSheet(workbook, tabName)
  const header = findHeader(sheet)

  const events: ImportEvent[] = []
  const nextId = eventIds()
  for (let number = header.row + 1; number <= sheet.rowCount; number += 1) {
    const row = Object.fromEntries(
      fields.map((field) => {
        const cell = sheet.getRow(number).getCell(header.column[field])
        const value = cellValue(cell)
        return [field, { value, text: asText(value), formula: cell.formula }]
      }),
    ) as Row
    if (fields.every((field) => !row[field].text)) continue

    const event = toEvent(row, options.cutoff)
    const id = nextId([
      tabName,
      fold(event.concept),
      event.period ?? fold(row.period.text),
      event.amountMinor ?? fold(row.amount.text),
    ])

    events.push({ id, source: { tab: tabName, row: number }, ...event })
  }
  return events
}
