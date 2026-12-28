import ExcelJS from 'exceljs'
import { describe, expect, it } from 'vitest'
import { readIou } from './iou.ts'
import { addIouTabs, calc, day, type IouRow, type OldRow } from './test-workbook.ts'

const cutoff = '2026-06-30'
const read = (current: readonly IouRow[] = [], old: readonly OldRow[] = []) =>
  readIou(addIouTabs(new ExcelJS.Workbook(), current, old), { cutoff })
const date = day('2025-05-08')
const unmatched = 'not matched with Sierra yet'

function only(row: IouRow) {
  const [event, ...rest] = read([row])
  if (!event || rest.length > 0) throw new Error('expected one event')
  return event
}

describe('current IOU tab', () => {
  it.each([
    ['Carlos paid', -500, 50000],
    ['Daniela paid', 500, -50000],
  ])('%s: the IOU is the negated sheet amount', (_, amount, iou) => {
    expect(only([date, 'Regalo inventado', amount])).toMatchObject({
      source: { tab: 'Saldo Daniela', row: 2 },
      status: 'unresolved',
      reasons: [unmatched],
      currency: 'ARS',
      paidDate: '2025-05-08',
      amountMinor: 50000,
      iouMinor: iou,
    })
  })

  it('keeps the total and divisor of a share formula', () => {
    expect(only([date, 'Regalo', calc('-9000/3', -3000)])).toMatchObject({
      split: { total: '9000', divisor: 3 },
      iouMinor: 300000,
    })
  })

  it('rounds a share with a fraction of a centavo and flags it', () => {
    expect(only([date, 'Regalo', calc('100/3', 100 / 3)])).toMatchObject({
      iouMinor: -3333,
      flags: ['ROUNDED'],
    })
  })

  it('skips a formula that leaves only float noise', () => {
    expect(only([date, 'Nada', calc('0.3-0.1-0.2', -2.7e-17)])).toMatchObject({
      status: 'skipped',
      reasons: ['no amount'],
    })
  })

  it('does not forgive a third decimal that was typed', () => {
    expect(only([date, 'Regalo', 1.005]).reasons).toContain('unreadable amount')
  })

  it.each([
    ['-Sierra!G139', [139]],
    ['-(Sierra!G138+Sierra!G140)', [138, 140]],
    ['-SUM(Sierra!G162:G164)', [162, 163, 164]],
    ['-Sierra!G165/2', [165]],
  ])('keeps the Sierra rows behind %s', (formula, rows) => {
    expect(only([date, 'Pago', calc(formula, -10)]).sierraRows).toEqual(rows)
  })

  it.each<[string, IouRow, string]>([
    ['no date', [null, 'Regalo', 5], 'no date'],
    ['a date written as text', ['8/5', 'Regalo', 5], 'unreadable date'],
    ['text as amount', [date, 'Regalo', 'mucho'], 'unreadable amount'],
    ['a value in the unnamed column', [date, 'Regalo', 5, 7], 'unexpected value in column C'],
  ])('reports %s', (_, row, reason) => {
    expect(only(row)).toMatchObject({ status: 'unresolved' })
    expect(only(row).reasons).toContain(reason)
  })

  it.each<[string, IouRow, string]>([
    ['no amount', [date, 'Pagos futuros', null], 'no amount'],
    ['a zero amount', [date, 'Nada', 0], 'no amount'],
    ['a later date', [day('2026-07-01'), 'Regalo', 5], 'dated after the cutoff'],
  ])('skips %s', (_, row, reason) => {
    expect(only(row)).toMatchObject({ status: 'skipped', reasons: [reason] })
  })

  it('ignores lines that only hold the running balance', () => {
    expect(read([[null, null, null]])).toEqual([])
  })

  it('does not copy the columns beside the ledger', () => {
    expect(JSON.stringify(only([date, 'Regalo', 5]))).not.toContain('texto-lateral')
  })

  it('refuses a workbook without the header', () => {
    const workbook = addIouTabs(new ExcelJS.Workbook())
    workbook.getWorksheet('Saldo Daniela')?.spliceRows(1, 1)
    expect(() => readIou(workbook, { cutoff })).toThrow(/No header row/)
  })
})

describe('old IOU tab', () => {
  const entries = (old: readonly OldRow[]) =>
    read([], old).map((event) => [event.source.row, event.status, event.iouMinor])
  const balance = (formula: string): OldRow => [date, 'Saldo a favor de alguien', calc(formula, 1)]

  it('takes the direction from how the balance line uses the entry', () => {
    expect(
      entries([
        [date, 'Regalo, pagó Dani', 10],
        [date, 'Impuestos de Daniela', -20],
        balance('C1+C2'),
        [date, 'Cuenta de Daniela', 30],
        balance('C3-C4'),
        [date, 'Regalo, pagó Dani', 40],
        balance('SUM(C5:C6)'),
      ]),
    ).toEqual([
      [1, 'unresolved', -1000],
      [2, 'unresolved', 2000],
      [3, 'skipped', undefined],
      [4, 'unresolved', 3000],
      [5, 'skipped', undefined],
      [6, 'unresolved', -4000],
      [7, 'skipped', undefined],
    ])
  })

  it('books the share line and skips the total it divides', () => {
    const events = read(
      [],
      [
        [date, 'Regalo de papá', 100],
        [null, null, calc('C1/2', 50), 'Por Persona'],
        balance('C2+C2'),
      ],
    )
    expect(events[0]).toMatchObject({ status: 'skipped', reasons: ['total divided in row 2'] })
    expect(events[1]).toMatchObject({
      concept: 'Regalo de papá',
      paidDate: '2025-05-08',
      iouMinor: -5000,
    })
  })

  it('does not guess the direction of an entry no balance line uses', () => {
    const [event] = read([], [[date, 'Suelto', 10]])
    expect(event?.iouMinor).toBeUndefined()
    expect(event?.reasons).toContain('no balance line gives the direction')
  })

  it('does not guess when a balance formula is not a plain sum', () => {
    const [event] = read([], [[date, 'Suelto', 10], balance('C1*2')])
    expect(event?.reasons).toContain('no balance line gives the direction')
  })

  it('keeps a divided total that a balance line also uses', () => {
    const [total] = read(
      [],
      [[date, 'Regalo', 100], [date, 'Parte', calc('C1/2', 50)], balance('C1+C2')],
    )
    expect(total).toMatchObject({ status: 'unresolved', iouMinor: -10000 })
    expect(total?.reasons).toContain('also divided in row 2')
  })

  it('keeps ids when a balance line or the cutoff changes', () => {
    const row: OldRow = [date, 'Regalo', 10]
    const [before] = read([], [row])
    const [used] = read([], [row, balance('C1+C1')])
    const [after] = readIou(addIouTabs(new ExcelJS.Workbook(), [], [row, balance('C1+C1')]), {
      cutoff: '2020-01-01',
    })
    expect([used?.id, after?.id]).toEqual([before?.id, before?.id])
  })

  it('keeps ids when a row is inserted above', () => {
    const ids = (old: readonly OldRow[]) => read([], old).map((event) => event.id)
    const row: OldRow = [date, 'Regalo', 10]
    expect(ids([[null, null, null], row])).toEqual(ids([row]))
  })
})
