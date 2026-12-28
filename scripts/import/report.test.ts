import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'
import { readCarlos } from './carlos.ts'
import { readIou } from './iou.ts'
import { iouTotals, renderReport } from './report.ts'
import { readSierra } from './sierra.ts'
import {
  addCarlosTab,
  addIouTabs,
  addUsdTab,
  day,
  paidBill,
  sierraWorkbook,
  type Row,
} from './test-workbook.ts'
import { readUsd } from './usd.ts'

const read = (rows: readonly Row[]) => readSierra(sierraWorkbook(rows), { cutoff: '2026-06-30' })

describe('iouTotals', () => {
  it.each<[string, Row, number]>([
    ['Carlos pays her month', { responsible: 'Daniela', payer: 'Carlos' }, 100001],
    ['she pays his month', { responsible: 'Carlos', payer: 'Daniela' }, -100001],
    ['Carlos pays his month', { responsible: 'Carlos', payer: 'Carlos' }, 0],
    ['she pays her month', { responsible: 'Daniela', payer: 'Daniela' }, 0],
  ])('counts %s', (_, change, ars) => {
    expect(iouTotals(read([{ ...paidBill, ...change }]))).toEqual({ ARS: ars, USD: 0, EUR: 0 })
  })

  it('adds ready events only', () => {
    const events = read([
      paidBill,
      { ...paidBill, period: 'Febrero 23', amount: 0.01 },
      { ...paidBill, concept: 'D-Arba' },
      { ...paidBill, period: 'Marzo 23', payer: undefined, method: undefined, paid: undefined },
    ])

    expect(iouTotals(events).ARS).toBe(100002)
  })
})

describe('renderReport', () => {
  const events = read([
    paidBill,
    { ...paidBill, concept: 'Alemania Internet', note: 'chequear' },
    { ...paidBill, period: 'Mayo 23', amount: undefined },
  ])
  const report = renderReport(events, '2026-06-30')

  it('counts events per status', () => {
    expect(report).toContain('| ready | 1 |')
    expect(report).toContain('| skipped | 1 |')
    expect(report).toContain('| unresolved | 1 |')
    expect(report).toContain('| open | 0 |')
  })

  it('shows the IOU of the ready events', () => {
    expect(report).toContain('| ARS | 1000.01 |')
  })

  it('lists unresolved, skipped and flagged rows with their source', () => {
    expect(report).toMatch(/## Unresolved[\s\S]*Sierra 6[\s\S]*no allocation rule/)
    expect(report).toMatch(/## Skipped[\s\S]*Sierra 7[\s\S]*no amount/)
    expect(report).toMatch(/## Flagged[\s\S]*Sierra 6[\s\S]*CHEQUEAR/)
  })

  it('names the accounts that do not exist yet', () => {
    expect(report).toMatch(/## Missing accounts[\s\S]*expense account in EUR/)
  })

  it('keeps a cell with pipes and line breaks on one table row', () => {
    const odd = renderReport(read([{ ...paidBill, concept: 'a|b\nc' }]), '2026-06-30')

    expect(odd).toContain('a\\|b c')
  })
})

describe('renderReport with the IOU tabs', () => {
  const date = day('2025-05-08')
  const workbook = addIouTabs(new ExcelJS.Workbook(), [
    [date, 'Regalo', -500],
    [date, 'Comida', 200],
    [day('2026-07-01'), 'Posterior', -900],
  ])
  const report = renderReport(readIou(workbook, { cutoff: '2026-06-30' }), '2026-06-30')

  it('counts events per tab', () => {
    expect(report).toContain('| Saldo Daniela | 0 | 0 | 1 | 2 |')
  })

  it('totals what each IOU tab says, apart from the ready events', () => {
    expect(report).toMatch(
      /## IOU written in the IOU tabs and worksheets[\s\S]*\| Saldo Daniela \| 300\.00 \|/,
    )
    expect(report).toContain('| ARS | 0.00 |')
  })

  it('shows the signed IOU change of a row', () => {
    expect(report).toContain('-200.00 ARS')
  })
})

describe('renderReport with written totals', () => {
  const check = { tab: 'Deudas ABL Sierra', label: 'TOTAL', writtenMinor: 1000 }

  it.each([
    [1000, 'yes'],
    [999, 'NO'],
  ])('says whether %i matches', (eventsMinor, answer) => {
    const report = renderReport([], '2026-06-30', [{ ...check, eventsMinor }])

    expect(report).toMatch(
      new RegExp(`## Written totals[\\s\\S]*\\| 10\\.00 \\|.*\\| ${answer} \\|`),
    )
  })
})

describe('renderReport with the Carlos and dollar tabs', () => {
  const workbook = addUsdTab(addCarlosTab(new ExcelJS.Workbook()))
  const options = { cutoff: '2026-06-30' }
  const usd = readUsd(workbook, options)
  const report = renderReport(
    [...readCarlos(workbook, options), ...usd.events],
    options.cutoff,
    usd.checks,
  )

  it('lists both tabs and the dollar amounts', () => {
    expect(report).toContain('| Carlos | 0 | 0 | 3 | 3 |')
    expect(report).toContain('| Ingresos en común | 0 | 0 | 0 | 2 |')
    expect(report).toContain('50.50 USD')
  })

  it('does not ask for a dollar expense account for a purchase', () => {
    expect(report).toMatch(/## Missing accounts\n\nNone\./)
  })
})
