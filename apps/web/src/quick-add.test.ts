import { describe, expect, it } from 'vitest'
import { buildQuickAddPreset, parseAmountMinor } from './quick-add'

describe('parseAmountMinor', () => {
  it.each([
    ['85000', 8_500_000],
    ['85000.5', 8_500_050],
    ['85000.05', 8_500_005],
    ['85000,05', 8_500_005],
    ['0.01', 1],
  ])('converts %s without floating-point arithmetic', (input, expected) => {
    expect(parseAmountMinor(input)).toBe(expected)
  })

  it.each(['', '0', '-1', '1.001', 'abc', '90071992547409.92'])(
    'rejects invalid amount %s',
    (input) => {
      expect(parseAmountMinor(input)).toBeUndefined()
    },
  )
})

describe('buildQuickAddPreset', () => {
  const base = {
    id: '00000000-0000-4000-8000-000000000100',
    date: '2026-12-28',
    description: 'Shared property expense',
    amountMinor: 100,
    currency: 'ARS' as const,
  }

  it.each(['mine', 'hers', 'shared'] as const)('builds the %s expense preset', (preset) => {
    expect(
      buildQuickAddPreset({
        ...base,
        preset,
        fundingAccountId: '00000000-0000-4000-8000-000000000101',
        categoryAccountId: '00000000-0000-4000-8000-000000000102',
      }),
    ).toEqual({
      ...base,
      preset,
      fundingAccountId: '00000000-0000-4000-8000-000000000101',
      categoryAccountId: '00000000-0000-4000-8000-000000000102',
    })
  })

  it.each(['pool-to-me', 'pool-to-her'] as const)('builds the %s transfer preset', (preset) => {
    expect(
      buildQuickAddPreset({
        ...base,
        preset,
        poolAccountId: '00000000-0000-4000-8000-000000000103',
        recipientAccountId: '00000000-0000-4000-8000-000000000104',
      }),
    ).toEqual({
      ...base,
      preset,
      poolAccountId: '00000000-0000-4000-8000-000000000103',
      recipientAccountId: '00000000-0000-4000-8000-000000000104',
    })
  })
})
