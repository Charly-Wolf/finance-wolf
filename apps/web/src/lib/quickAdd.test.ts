import { describe, expect, it } from 'vitest'
import { buildQuickAddPreset } from './quickAdd'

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

  it('builds the shared income preset', () => {
    const input = {
      ...base,
      preset: 'shared-income' as const,
      receivingAccountId: '00000000-0000-4000-8000-000000000105',
      incomeAccountId: '00000000-0000-4000-8000-000000000106',
    }

    expect(buildQuickAddPreset(input)).toEqual(input)
  })
})
