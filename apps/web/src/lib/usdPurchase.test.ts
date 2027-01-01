import { createTransactionRequestSchema } from '@finance-wolf/shared'
import { describe, expect, it } from 'vitest'
import { buildUsdPurchase } from './quickAdd'
import { presetIouDelta } from './iouEffect'
import { formatRate } from './money'
import { usdAccounts } from './usdFixtures'

const [poolArs, , carlosUsd, danielaUsd, fxArs, fxUsd, danielaArs] = usdAccounts.map(({ id }) => id)

const input = (owner: 'half' | 'carlos' | 'daniela') => ({
  id: '00000000-0000-4000-8000-000000000100',
  date: '2026-12-28',
  description: 'Dólares',
  owner,
  arsMinor: 5_336_001,
  usdMinor: 10_000,
  poolArsAccountId: poolArs!,
  carlosUsdAccountId: carlosUsd!,
  danielaUsdAccountId: danielaUsd!,
  fxArsAccountId: fxArs!,
  fxUsdAccountId: fxUsd!,
  fxRate: '533.6001',
})

describe('USD purchase', () => {
  it.each([
    ['half', carlosUsd!, 'usd-half', 'carlosUsdAccountId', 0],
    ['carlos', carlosUsd!, 'usd-carlos', 'carlosUsdAccountId', -2_668_000],
    ['daniela', danielaUsd!, 'usd-daniela', 'danielaUsdAccountId', 2_668_001],
  ] as const)('builds the %s request and its peso effect', (owner, usd, preset, field, delta) => {
    const request = buildUsdPurchase(input(owner))

    expect(createTransactionRequestSchema.parse(request)).toEqual(request)
    expect(request).toMatchObject({ preset, [field]: usd, fxSource: 'Banco Nación' })
    expect(presetIouDelta(request, usdAccounts)).toBe(delta)
  })
})

describe('USD purchase with part of a withdrawal', () => {
  it.each([
    [10_672_002, 0],
    [12_000_000, 663_999],
  ])('builds the request for %i withdrawn and its peso effect', (withdrawnMinor, delta) => {
    const request = buildUsdPurchase({
      ...input('carlos'),
      owner: 'split',
      withdrawnMinor,
      danielaArsAccountId: danielaArs!,
    })

    expect(createTransactionRequestSchema.parse(request)).toEqual(request)
    expect(request).toMatchObject({
      preset: 'usd-carlos-rest-daniela',
      withdrawnMinor,
      arsMinor: 5_336_001,
      danielaArsAccountId: danielaArs,
      carlosUsdAccountId: carlosUsd,
    })
    expect(presetIouDelta(request, usdAccounts)).toBe(delta)
  })
})

describe('formatRate', () => {
  it.each([
    ['533.6', 'AR$ 533,60'],
    ['1000', 'AR$ 1.000,00'],
    ['1234.5678', 'AR$ 1.234,5678'],
    ['0.0001', 'AR$ 0,0001'],
  ])('shows %s as %s', (rate, expected) => {
    expect(formatRate(rate).replace(/\s/g, ' ')).toBe(expected)
  })
})
