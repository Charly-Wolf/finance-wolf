import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'
import { addUsdTab, day } from './test-workbook.ts'
import { readUsd } from './usd.ts'

const read = (cells: Record<string, ExcelJS.CellValue> = {}, cutoff = '2026-06-30') => {
  const workbook = addUsdTab(new ExcelJS.Workbook())
  const sheet = workbook.getWorksheet('Ingresos en común')!
  for (const [address, value] of Object.entries(cells)) sheet.getCell(address).value = value
  return readUsd(workbook, { cutoff })
}

describe('dollar block', () => {
  it('reads one purchase per row and ignores the empty formula rows', () => {
    const { events } = read()

    expect(events).toHaveLength(2)
    expect(events[0]).toMatchObject({
      source: { tab: 'Ingresos en común', row: 3 },
      kind: 'usd-purchase',
      status: 'unresolved',
      reasons: ['no pesos paid for the dollars', 'owner of the dollars not confirmed'],
      currency: 'USD',
      paidDate: '2024-01-05',
      amountMinor: 10000,
    })
    expect(events[0]!.fundingAccountCode).toBeUndefined()
  })

  it('keeps the note beside the block', () => {
    expect(read().events[1]).toMatchObject({ note: 'nota dudosa CHEQUEAR', flags: ['CHEQUEAR'] })
  })

  it('checks the written running balance', () => {
    expect(read().checks).toEqual([
      {
        tab: 'Ingresos en común',
        label: 'USD balance',
        writtenMinor: 15050,
        eventsMinor: 15050,
      },
    ])
  })

  it('takes money out off the balance and says so', () => {
    const { events, checks } = read({ I4: null, J4: 30, K4: { formula: 'K3-J4', result: 70 } })

    expect(events[1]).toMatchObject({ amountMinor: 3000 })
    expect(events[1]!.kind).toBeUndefined()
    expect(events[1]!.reasons).toContain('money taken out, not a purchase')
    expect(checks[0]).toMatchObject({ writtenMinor: 7000, eventsMinor: 7000 })
  })

  it('skips purchases after the cutoff', () => {
    expect(read({}, '2024-01-31').events[1]).toMatchObject({
      status: 'skipped',
      reasons: ['dated after the cutoff'],
    })
  })

  it.each([
    [{ G3: null }, 'no date'],
    [{ G3: 'enero' }, 'unreadable date'],
    [{ I3: 'cien' }, 'unreadable amount'],
  ])('does not guess %j', (cells, reason) => {
    expect(read(cells).events[0]!.reasons).toContain(reason)
  })

  it('keeps ids when a row moves', () => {
    const moved = read({
      G3: day('2023-12-01'),
      I3: 1,
      G6: day('2024-01-05'),
      H6: 'Compra usd',
      I6: 100,
    })

    expect(moved.events.at(-1)!.id).toBe(read().events[0]!.id)
  })

  it('fails when the block is missing', () => {
    expect(() => read({ G1: 'otra' })).toThrow(/USD Carlos/)
  })
})
