import { describe, expect, it } from 'vitest'
import { readSierra } from './sierra.ts'
import { day, paidBill, sierraWorkbook, type Row } from './test-workbook.ts'

const cutoff = '2026-06-30'
const read = (rows: readonly Row[]) => readSierra(sierraWorkbook(rows), { cutoff })
const only = (row: Row) => {
  const [event, ...rest] = read([row])
  if (!event || rest.length > 0) throw new Error('expected one event')
  return event
}

describe('readSierra', () => {
  it('turns a paid rotation bill into a ready event', () => {
    expect(only(paidBill)).toMatchObject({
      status: 'ready',
      reasons: [],
      flags: [],
      concept: 'A-Sanitario',
      period: '2023-01',
      dueDate: '2023-01-20',
      paidDate: '2023-01-15',
      amountMinor: 100001,
      currency: 'ARS',
      responsible: 'D',
      payer: 'C',
      expenseAccountCode: 'P:Sierra:Water',
      fundingAccountCode: 'C:Galicia:ARS',
      source: { tab: 'Sierra', row: 5 },
    })
  })

  it.each([
    ['B-ABL', 'P:Sierra:Muni'],
    ['C-Luz', 'P:Sierra:Coop-Electric'],
  ])('books %s to %s', (concept, code) => {
    expect(only({ ...paidBill, concept })).toMatchObject({
      status: 'ready',
      expenseAccountCode: code,
    })
  })

  it.each([
    ['Carlos', 'Mercado Pago', 'C:MercadoPago:ARS'],
    ['Carlos', 'Provincianet', 'C:Unreconciled:ARS'],
    ['Carlos', 'N26', 'C:Unreconciled:ARS'],
    ['Carlos', undefined, 'C:Unreconciled:ARS'],
    ['Daniela', 'Galicia', 'D:Unreconciled:ARS'],
    ['Daniela', 'Pagar Link', 'D:Unreconciled:ARS'],
  ])('funds %s paying with %s from %s', (payer, method, code) => {
    expect(only({ ...paidBill, payer, method })).toMatchObject({ fundingAccountCode: code })
  })

  it('keeps an unpaid bill open', () => {
    const event = only({ ...paidBill, payer: undefined, method: undefined, paid: undefined })

    expect(event).toMatchObject({ status: 'open', reasons: [] })
    expect(event.fundingAccountCode).toBeUndefined()
  })

  it.each<[string, Row, RegExp]>([
    ['no amount', { amount: undefined }, /no amount/],
    ['payment after the cutoff', { paid: day('2026-07-01') }, /after the cutoff/],
  ])('skips a row with %s', (_, change, reason) => {
    const event = only({ ...paidBill, ...change })

    expect(event.status).toBe('skipped')
    expect(event.reasons.join()).toMatch(reason)
  })

  it('keeps a payment made on the cutoff day', () => {
    expect(only({ ...paidBill, paid: day(cutoff) }).status).toBe('ready')
  })

  it.each<[string, Row, RegExp]>([
    ['ARBA', { concept: 'D-Arba' }, /split/],
    ['an Ezeiza item', { concept: 'Ezeiza Municipal' }, /no allocation rule/],
    ['an Alemania item', { concept: 'Alemania Internet' }, /no allocation rule/],
    ['an unknown concept', { concept: 'Regalo' }, /unknown concept/],
    ['no responsible', { responsible: undefined }, /responsible/],
    ['an unknown responsible', { responsible: 'Ambos' }, /responsible/],
    ['no payer', { payer: undefined }, /payer/],
    ['an unknown payer', { payer: 'Pozo' }, /payer/],
    ['no paid date', { paid: undefined }, /no paid date/],
    ['a text paid date', { paid: 'ayer' }, /paid date/],
    ['a text due date', { due: 'pronto' }, /due date/],
    ['an unreadable period', { period: '2022-' }, /period/],
    ['three decimals', { amount: 10.005 }, /amount/],
    ['a formula without a value', { amount: { formula: 'A1*2' } }, /amount/],
  ])('leaves %s unresolved', (_, change, reason) => {
    const event = only({ ...paidBill, ...change })

    expect(event.status).toBe('unresolved')
    expect(event.reasons.join()).toMatch(reason)
  })

  it('marks Alemania amounts as euros', () => {
    expect(only({ ...paidBill, concept: 'Alemania Internet' }).currency).toBe('EUR')
  })

  it('keeps the total and divisor of a split formula', () => {
    const event = only({
      ...paidBill,
      concept: 'D-Arba',
      amount: { formula: '39400/3', result: 39400 / 3 },
    })

    expect(event.split).toEqual({ total: '39400', divisor: 3 })
  })

  it('reads the value of a formula and of rich text', () => {
    const event = only({
      ...paidBill,
      amount: { formula: 'A1+B1', result: 250 },
      payer: { richText: [{ text: 'Car' }, { text: 'los' }] },
    })

    expect(event).toMatchObject({ status: 'ready', amountMinor: 25000, payer: 'C' })
  })

  it('flags open to-do notes and keeps the note verbatim', () => {
    const note = 'FALTA COMPROBANTE, chequear y AGREGAR pago'

    expect(only({ ...paidBill, note })).toMatchObject({
      note,
      flags: ['FALTA COMPROBANTE', 'CHEQUEAR', 'AGREGAR'],
    })
  })

  it('never outputs the header block or the side columns', () => {
    const output = JSON.stringify(read([paidBill]))

    expect(output).not.toMatch(/inventad|00000000|resumen-lateral/)
  })

  it('ignores rows with no mapped cell', () => {
    expect(read([{}, paidBill, {}])).toHaveLength(1)
  })

  it('keeps event ids when a row is inserted above', () => {
    const before = read([paidBill])
    const after = read([{ ...paidBill, period: 'Febrero 23' }, paidBill])

    expect(after[1]?.id).toBe(before[0]?.id)
    expect(after[0]?.id).not.toBe(before[0]?.id)
  })

  it('gives identical rows different ids', () => {
    const [first, second] = read([paidBill, paidBill])

    expect(first?.id).not.toBe(second?.id)
  })

  it('fails when the tab is missing', () => {
    expect(() => readSierra(sierraWorkbook([], 'Otra'), { cutoff })).toThrow(/Sierra/)
  })

  it('names the missing columns when there is no header row', () => {
    const workbook = sierraWorkbook([])
    workbook.getWorksheet('Sierra')!.getRow(4).getCell(6).value = 'Importe'

    expect(() => readSierra(workbook, { cutoff })).toThrow(/Monto/)
  })
})
