import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'
import { readArrears } from './arrears.ts'
import { addArrearsTab } from './test-workbook.ts'

const read = (cutoff = '2026-06-30') =>
  readArrears(addArrearsTab(new ExcelJS.Workbook()), { cutoff })

describe('arrears tab', () => {
  it('reads one paid item per row with principal and interest', () => {
    const { events } = read()

    expect(events).toHaveLength(3)
    expect(events[0]).toMatchObject({
      source: { tab: 'Deudas ABL Sierra', row: 2 },
      status: 'unresolved',
      dueDate: '2019-05-10',
      paidDate: '2023-03-16',
      payer: 'C',
      fundingAccountCode: 'C:Unreconciled:ARS',
      expenseAccountCode: 'P:Sierra:Muni',
      principalMinor: 50000,
      interestMinor: 70025,
      amountMinor: 120025,
    })
  })

  it('takes who paid and when from the total that adds the row', () => {
    expect(read().events[1]).toMatchObject({ paidDate: '2023-03-17' })
  })

  it('does not guess who owes arrears', () => {
    for (const event of read().events) {
      expect(event.responsible).toBeUndefined()
      expect(event.iouMinor).toBeUndefined()
      expect(event.reasons).toContain('no allocation rule for arrears')
    }
  })

  it('skips items paid after the cutoff', () => {
    expect(read('2023-01-01').events.map((e) => e.status)).toEqual([
      'skipped',
      'skipped',
      'skipped',
    ])
  })

  it('checks the written total', () => {
    expect(read().checks).toEqual([
      { tab: 'Deudas ABL Sierra', label: 'TOTAL', writtenMinor: 232085, eventsMinor: 232085 },
    ])
  })
})

describe('payment lines', () => {
  const changed = (cells: Record<string, ExcelJS.CellValue>) => {
    const workbook = addArrearsTab(new ExcelJS.Workbook())
    const sheet = workbook.getWorksheet('Deudas ABL Sierra')!
    for (const [address, value] of Object.entries(cells)) sheet.getCell(address).value = value
    return readArrears(workbook, { cutoff: '2026-06-30' }).events
  }

  it('covers every row of a range', () => {
    const events = changed({ E6: { formula: 'SUM(E2:E4)', result: 2320.85 }, G7: null })

    expect(events[1]).toMatchObject({ payer: 'C' })
  })

  it('reads a payment by Daniela', () => {
    const events = changed({ G7: 'Pagado por Daniela 17/03/23' })

    expect(events[1]).toMatchObject({ payer: 'D', fundingAccountCode: 'D:Unreconciled:ARS' })
  })
})
