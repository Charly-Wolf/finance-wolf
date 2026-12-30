import type { Currency } from '@finance-wolf/shared'
import { describe, expect, it } from 'vitest'
import { formatMoney, formatMoneyMinor, minorToAmountInput, parseAmountMinor } from './money'

describe('formatMoneyMinor', () => {
  it.each<[string, number, Currency, string]>([
    ['es-AR', 8_500_025, 'ARS', 'AR$ 85.000,25'],
    ['es-AR', -75, 'USD', '-US$ 0,75'],
    ['en-US', 0, 'EUR', '€0.00'],
  ])('formats %s money from integer minor units', (locale, minor, currency, expected) => {
    expect(formatMoneyMinor(minor, currency, locale).replace(/\s/g, ' ')).toBe(
      expected.replace(/\s/g, ' '),
    )
  })
})

describe('formatMoney', () => {
  it('formats with the Argentine locale', () => {
    expect(formatMoney(8_500_025, 'ARS')).toBe(formatMoneyMinor(8_500_025, 'ARS', 'es-AR'))
  })
})

describe('minorToAmountInput', () => {
  it.each([
    [5, '0,05'],
    [-10_001, '100,01'],
    [123_456_789, '1.234.567,89'],
  ])('writes %s minor units as an unsigned input value', (minor, expected) => {
    expect(minorToAmountInput(minor)).toBe(expected)
  })
})

describe('parseAmountMinor', () => {
  it.each([
    ['85000', 8_500_000],
    ['85000.5', 8_500_050],
    ['85000.05', 8_500_005],
    ['85000,05', 8_500_005],
    ['0.01', 1],
    ['1.234', 123_400],
    ['1.234.567,89', 123_456_789],
  ])('converts %s without floating-point arithmetic', (input, expected) => {
    expect(parseAmountMinor(input)).toBe(expected)
  })

  it.each(['', '0', '-1', '1,001', 'abc', '1,234.56', '1.23.456', '0.123', '90071992547409.92'])(
    'rejects invalid amount %s',
    (input) => {
      expect(parseAmountMinor(input)).toBeUndefined()
    },
  )
})
