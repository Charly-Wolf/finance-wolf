import { describe, expect, it } from 'vitest'
import { parseAmount, parseDate, parsePeriod, parseSplitFormula } from './normalize.ts'

describe('parseAmount', () => {
  it.each([
    [1234, 123400],
    [1234.56, 123456],
    [0.07, 7],
    [19.99, 1999],
    [13133.33, 1313333],
    ['1234', 123400],
    ['$ 1.234,56', 123456],
    ['1.234', 123400],
    ['12,5', 1250],
  ])('reads %s as %i minor units', (value, minor) => {
    expect(parseAmount(value)).toEqual({ status: 'ok', value: minor })
  })

  it.each([null, undefined, '', '  '])('reports %j as empty', (value) => {
    expect(parseAmount(value)).toEqual({ status: 'empty' })
  })

  it.each([39400 / 3, 0, -5, '1,234.56', '12.5', 'ver recibo', '1.234,567', new Date(0)])(
    'rejects %s',
    (value) => {
      expect(parseAmount(value)).toEqual({ status: 'invalid' })
    },
  )
})

describe('parseDate', () => {
  it('takes the calendar day of a date cell from its UTC parts', () => {
    expect(parseDate(new Date('2023-03-05T00:00:00.000Z'))).toEqual({
      status: 'ok',
      value: '2023-03-05',
    })
  })

  it('reports an empty cell', () => {
    expect(parseDate(null)).toEqual({ status: 'empty' })
  })

  it.each(['5/3', 'pendiente', 45000, new Date('nope')])('rejects %s', (value) => {
    expect(parseDate(value)).toEqual({ status: 'invalid' })
  })
})

describe('parsePeriod', () => {
  it.each([
    ['Enero 23', '2023-01'],
    ['  septiembre 2024 ', '2024-09'],
    ['Setiembre 23', '2023-09'],
    ['Anual 23', '2023'],
    ['2023', '2023'],
    [2024, '2024'],
  ])('reads %s as %s', (value, period) => {
    expect(parsePeriod(value)).toEqual({ status: 'ok', value: period })
  })

  it.each(['2022-', 'Enero', 'Cuota 3', 23, new Date('2023-01-01')])('rejects %s', (value) => {
    expect(parsePeriod(value)).toEqual({ status: 'invalid' })
  })
})

describe('parseSplitFormula', () => {
  it('keeps the total and the divisor of a hand-made split', () => {
    expect(parseSplitFormula('39400/3')).toEqual({ total: '39400', divisor: 3 })
    expect(parseSplitFormula('=1000.50 / 2')).toEqual({ total: '1000.50', divisor: 2 })
  })

  it.each([undefined, 'SUM(A1:A3)', '10+2', '10/0'])('ignores %s', (formula) => {
    expect(parseSplitFormula(formula)).toBeUndefined()
  })
})
