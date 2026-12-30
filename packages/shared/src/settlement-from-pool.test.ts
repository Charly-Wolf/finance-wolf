import { describe, expect, it } from 'vitest'
import { buildPreset, calculateIouDeltas, reverseTransaction, type LedgerAccount } from './ledger'

const accounts = new Map<string, LedgerAccount>(
  (['pool', 'carlos', 'daniela'] as const).map((id) => [
    id,
    {
      id,
      kind: 'asset',
      currency: 'ARS',
      owner: id === 'pool' ? 'P' : id === 'carlos' ? 'C' : 'D',
    },
  ]),
)

describe('a settlement from the pool', () => {
  // Positive means Daniela owes Carlos; an odd centavo of the pool is Carlos's.
  it.each([
    ['carlos', 10_000, -5_000],
    ['carlos', 10_001, -5_000],
    ['daniela', 10_000, 5_000],
    ['daniela', 9_999, 5_000],
  ])('paid to %s, %i changes the debt by %i', (toAccountId, amountMinor, change) => {
    const transaction = buildPreset({
      preset: 'settlement',
      amountMinor,
      currency: 'ARS',
      fromAccountId: 'pool',
      toAccountId,
    })

    expect(calculateIouDeltas(transaction, accounts).ARS).toBe(change)
    expect(calculateIouDeltas(reverseTransaction(transaction), accounts).ARS).toBe(-change)
  })
})
