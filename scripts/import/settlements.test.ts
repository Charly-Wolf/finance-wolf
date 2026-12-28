import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'
import { readSettlements } from './settlements.ts'
import { addSettlementTabs } from './test-workbook.ts'

const repairTab = 'Saldo con Daniela 11-4-23'
const monthTab = 'Saldo con Daniela 10-3-23'

const read = (change?: (workbook: ExcelJS.Workbook) => void, cutoff = '2026-06-30') => {
  const workbook = addSettlementTabs(new ExcelJS.Workbook())
  change?.(workbook)
  return readSettlements(workbook, { cutoff })
}
const at = (result: ReturnType<typeof read>, tab: string, row: number) => {
  const event = result.events.find((e) => e.source.tab === tab && e.source.row === row)
  if (!event) throw new Error(`no event at ${tab} ${row}`)
  return event
}

describe('repair worksheet', () => {
  it('books half of a repair Daniela paid', () => {
    const event = at(read(), repairTab, 2)

    expect(event).toMatchObject({
      status: 'unresolved',
      payer: 'D',
      amountMinor: 3000000,
      split: { total: '30000', divisor: 2 },
      iouMinor: -1500000,
    })
    expect(event.reasons).toContain('no date')
  })

  it('books the taxes Carlos paid for her, with the Sierra rows', () => {
    expect(at(read(), repairTab, 5)).toMatchObject({
      payer: 'C',
      responsible: 'D',
      iouMinor: 400050,
      sierraRows: [26, 27],
    })
  })

  it('skips the half and the difference, keeping the note of the difference', () => {
    const result = read()

    expect(at(result, repairTab, 4)).toMatchObject({ status: 'skipped' })
    expect(at(result, repairTab, 9)).toMatchObject({
      status: 'skipped',
      flags: ['CHEQUEAR'],
      note: 'A favor Daniela · SALDADO inventado CHEQUEAR',
    })
  })

  it('leaves a line that does not say who paid without an IOU change', () => {
    const event = at(
      read((w) => (w.getWorksheet(repairTab)!.getCell('C2').value = null)),
      repairTab,
      2,
    )

    expect(event.iouMinor).toBeUndefined()
    expect(event.reasons).toContain('no known payer')
  })
})

describe('month worksheet', () => {
  it.each([
    ['a shared bill Carlos paid', 2, 50000],
    ['her debt, whole', 3, 30000],
    ['what she paid, whole', 5, -200000],
    ['the transfer of the difference', 9, 120000],
  ])('books %s', (_, row, iou) => {
    expect(at(read(), monthTab, row)).toMatchObject({ status: 'unresolved', iouMinor: iou })
  })

  it('dates the transfer from its note', () => {
    expect(at(read(), monthTab, 9)).toMatchObject({
      paidDate: '2023-03-09',
      payer: 'C',
      fundingAccountCode: 'C:MercadoPago:ARS',
    })
  })

  it('skips the transfer after the cutoff', () => {
    expect(at(read(undefined, '2023-01-01'), monthTab, 9).status).toBe('skipped')
  })

  it('skips a difference with no transfer note', () => {
    const result = read((w) => (w.getWorksheet(monthTab)!.getCell('C9').value = null))

    expect(at(result, monthTab, 9).status).toBe('skipped')
  })

  it('skips an item without amount and the totals', () => {
    const result = read()

    expect(at(result, monthTab, 4)).toMatchObject({ status: 'skipped', reasons: ['no amount'] })
    expect(at(result, monthTab, 7).status).toBe('skipped')
    expect(at(result, monthTab, 10).status).toBe('skipped')
  })

  it('gives no IOU change to a shared bill if no formula says the share', () => {
    const result = read((w) => (w.getWorksheet(monthTab)!.getCell('B10').value = 800))

    expect(at(result, monthTab, 2).iouMinor).toBeUndefined()
  })
})

it('checks each written difference against the items', () => {
  expect(read().checks).toEqual([
    { tab: repairTab, label: 'Diferencia', writtenMinor: 599950, eventsMinor: 599950 },
    { tab: monthTab, label: 'Diferencia', writtenMinor: 120000, eventsMinor: 120000 },
  ])
})
