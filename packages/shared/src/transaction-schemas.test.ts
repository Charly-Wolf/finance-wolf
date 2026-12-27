import { describe, expect, it } from 'vitest'
import {
  createTransactionRequestSchema,
  reversalRequestSchema,
  transactionListQuerySchema,
} from './transaction-schemas'

let nextUuid = 1
const uuid = () => `00000000-0000-4000-8000-${String(nextUuid++).padStart(12, '0')}`

function manualTransaction() {
  return {
    id: uuid(),
    date: '2024-02-29',
    kind: 'expense',
    description: 'Shared property expense',
    postings: [{ accountId: uuid(), amountMinor: 100, currency: 'ARS' }],
    allocations: [
      { currency: 'ARS', person: 'C', shareMinor: 50 },
      { currency: 'ARS', person: 'D', shareMinor: 50 },
    ],
  }
}

describe('createTransactionRequestSchema', () => {
  it('accepts a manual transaction with Daniela allocation', () => {
    expect(createTransactionRequestSchema.safeParse(manualTransaction()).success).toBe(true)
  })

  it('rejects invalid calendar dates and non-integer minor units', () => {
    const invalidDate = { ...manualTransaction(), date: '2026-02-30' }
    const fractionalAmount = {
      ...manualTransaction(),
      postings: [{ accountId: uuid(), amountMinor: 1.5, currency: 'ARS' }],
    }

    expect(createTransactionRequestSchema.safeParse(invalidDate).success).toBe(false)
    expect(createTransactionRequestSchema.safeParse(fractionalAmount).success).toBe(false)
  })

  it('rejects the old S person code', () => {
    const request = manualTransaction()
    request.allocations[1]!.person = 'S'

    expect(createTransactionRequestSchema.safeParse(request).success).toBe(false)
  })

  it('accepts a USD preset with decimal-minor-unit fields', () => {
    const request = {
      id: uuid(),
      date: '2026-12-28',
      description: 'USD purchase',
      preset: 'usd-carlos',
      arsMinor: 1000,
      usdMinor: 10,
      poolArsAccountId: uuid(),
      carlosUsdAccountId: uuid(),
      fxArsAccountId: uuid(),
      fxUsdAccountId: uuid(),
      fxRate: '100.5',
      fxSource: 'BCRA',
    }

    expect(createTransactionRequestSchema.safeParse(request).success).toBe(true)
  })

  it('requires FX metadata for FX transactions', () => {
    const request = {
      ...manualTransaction(),
      kind: 'fx',
      fxRate: '0',
      fxSource: 'BCRA',
    }
    const missingRate = { ...request, fxRate: undefined }
    const zeroRate = { ...request, fxRate: '0' }

    expect(createTransactionRequestSchema.safeParse(missingRate).success).toBe(false)
    expect(createTransactionRequestSchema.safeParse(zeroRate).success).toBe(false)
  })
})

describe('reversalRequestSchema', () => {
  it('requires a client UUID and a valid date-only value', () => {
    expect(reversalRequestSchema.safeParse({ id: uuid(), date: '2026-12-28' }).success).toBe(true)
    expect(reversalRequestSchema.safeParse({ id: 'not-a-uuid', date: '2026-12-28' }).success).toBe(
      false,
    )
    expect(reversalRequestSchema.safeParse({ id: uuid(), date: '2026-02-30' }).success).toBe(false)
  })

  describe('transactionListQuerySchema', () => {
    it('accepts date bounds and rejects a reversed range', () => {
      expect(
        transactionListQuerySchema.safeParse({ from: '2026-12-27', to: '2026-12-28' }).success,
      ).toBe(true)
      expect(
        transactionListQuerySchema.safeParse({ from: '2026-12-28', to: '2026-12-27' }).success,
      ).toBe(false)
    })
  })
})
