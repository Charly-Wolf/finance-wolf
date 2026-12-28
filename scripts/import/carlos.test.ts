import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'
import { readCarlos } from './carlos.ts'
import { addCarlosTab, day } from './test-workbook.ts'

const read = (cells: Record<string, ExcelJS.CellValue> = {}, cutoff = '2026-06-30') => {
  const workbook = addCarlosTab(new ExcelJS.Workbook())
  const sheet = workbook.getWorksheet('Carlos')!
  for (const [address, value] of Object.entries(cells)) sheet.getCell(address).value = value
  return readCarlos(workbook, { cutoff })
}

const find = (events: ReturnType<typeof read>, concept: string, period: string) =>
  events.find((event) => event.concept === concept && event.period === period)

describe('Carlos tab', () => {
  it('reads one bill per concept and month, waiting for who paid it', () => {
    const events = read()

    expect(events).toHaveLength(6)
    expect(events[0]).toMatchObject({
      source: { tab: 'Carlos', row: 3 },
      status: 'unresolved',
      reasons: ['no known payer'],
      currency: 'ARS',
      period: '2024-10',
      paidDate: '2024-10-15',
      amountMinor: 100000,
      responsible: 'C',
      expenseAccountCode: 'C:Tax:Monotributo',
    })
    expect(events[0]!.fundingAccountCode).toBeUndefined()
  })

  it.each([
    ['Municipal Ezeiza', 'C:Ezeiza:Municipal'],
    ['Arba Ezeiza', 'C:ARBA'],
  ])('books %s', (concept, expenseAccountCode) => {
    expect(find(read(), concept, '2024-10')).toMatchObject({ expenseAccountCode })
  })

  it('keeps an amount without a paid date for the owner', () => {
    expect(find(read(), 'Monotributo', '2024-11')).toMatchObject({
      status: 'unresolved',
      amountMinor: 110050,
      reasons: ['no paid date', 'no known payer'],
    })
  })

  it('skips empty cells', () => {
    expect(find(read(), 'Arba Ezeiza', '2024-11')).toMatchObject({
      status: 'skipped',
      reasons: ['no amount'],
    })
  })

  it('skips what was paid after the cutoff', () => {
    expect(read({}, '2024-09-30')[0]).toMatchObject({
      status: 'skipped',
      reasons: ['paid after the cutoff'],
    })
  })

  it.each([
    [{ B3: 'mucho' }, 'unreadable amount'],
    [{ C3: 'ayer' }, 'unreadable paid date'],
    [{ B1: 'Octubre' }, 'unreadable period'],
    [{ A3: 'Otra cosa' }, 'unknown concept'],
  ])('does not guess %j', (cells, reason) => {
    expect(read(cells)[0]!.reasons).toContain(reason)
  })

  it('keeps ids when a row is inserted', () => {
    const moved = read({
      A3: 'Nuevo',
      B3: 1,
      C3: day('2024-10-01'),
      D3: null,
      A6: 'Monotributo',
      B6: 1000,
      C6: day('2024-10-15'),
    })

    expect(find(moved, 'Monotributo', '2024-10')!.id).toBe(read()[0]!.id)
  })

  it('fails when the header row is missing', () => {
    expect(() => read({ B2: 'x' })).toThrow(/No header row/)
  })
})
