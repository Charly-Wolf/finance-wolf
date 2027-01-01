import { describe, expect, it } from 'vitest'
import {
  createTransactionRequestSchema,
  replaceTransactionRequestSchema,
  reversalRequestSchema,
  transactionListQuerySchema,
  transactionListSchema,
} from './transaction-schemas'

let nextUuid = 1
const uuid = () => `00000000-0000-4000-8000-${String(nextUuid++).padStart(12, '0')}`

function manualTransaction() {
  return {
    id: uuid(),
    date: '2024-02-29',
    kind: 'opening',
    description: 'Opening balances',
    postings: [{ accountId: uuid(), amountMinor: 100, currency: 'ARS' }],
    allocations: [
      { currency: 'ARS', person: 'C', shareMinor: 50 },
      { currency: 'ARS', person: 'D', shareMinor: 50 },
    ],
  }
}

describe('createTransactionRequestSchema', () => {
  it('accepts postings sent by hand only for an opening', () => {
    expect(createTransactionRequestSchema.safeParse(manualTransaction()).success).toBe(true)
    for (const kind of ['expense', 'income', 'transfer', 'fx', 'settlement']) {
      const request = { ...manualTransaction(), kind }
      expect(createTransactionRequestSchema.safeParse(request).success).toBe(false)
    }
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

  it('accepts a USD purchase for Daniela and requires its rate and source', () => {
    const request = {
      id: uuid(),
      date: '2026-12-28',
      description: 'USD purchase',
      preset: 'usd-daniela',
      arsMinor: 1000,
      usdMinor: 10,
      poolArsAccountId: uuid(),
      danielaUsdAccountId: uuid(),
      fxArsAccountId: uuid(),
      fxUsdAccountId: uuid(),
      fxRate: '100',
      fxSource: 'Banco Nación',
    }
    const accepts = (value: unknown) => createTransactionRequestSchema.safeParse(value).success

    expect(accepts(request)).toBe(true)
    expect(accepts({ ...request, fxRate: undefined })).toBe(false)
    expect(accepts({ ...request, fxSource: undefined })).toBe(false)
    expect(accepts({ ...request, danielaUsdAccountId: undefined })).toBe(false)
  })

  it('accepts a purchase with part of a withdrawal and requires all its fields', () => {
    const request = {
      id: uuid(),
      date: '2026-12-28',
      description: 'USD purchase',
      preset: 'usd-carlos-rest-daniela',
      withdrawnMinor: 2000,
      arsMinor: 1000,
      usdMinor: 10,
      poolArsAccountId: uuid(),
      danielaArsAccountId: uuid(),
      carlosUsdAccountId: uuid(),
      fxArsAccountId: uuid(),
      fxUsdAccountId: uuid(),
      fxRate: '100',
      fxSource: 'Banco Nación',
    }
    const accepts = (value: unknown) => createTransactionRequestSchema.safeParse(value).success

    expect(accepts(request)).toBe(true)
    for (const field of ['withdrawnMinor', 'danielaArsAccountId', 'fxRate', 'fxSource']) {
      expect(accepts({ ...request, [field]: undefined })).toBe(false)
    }
    expect(accepts({ ...request, withdrawnMinor: 2000.5 })).toBe(false)
    expect(accepts({ ...request, preset: 'usd-carlos' })).toBe(false)
  })

  it('accepts a shared income preset without FX metadata', () => {
    const request = {
      id: uuid(),
      date: '2026-12-28',
      description: 'Rent',
      preset: 'shared-income',
      amountMinor: 1000,
      currency: 'ARS',
      receivingAccountId: uuid(),
      incomeAccountId: uuid(),
    }

    expect(createTransactionRequestSchema.safeParse(request).success).toBe(true)
    expect(
      createTransactionRequestSchema.safeParse({ ...request, fxRate: '1', fxSource: 'x' }).success,
    ).toBe(false)
    expect(
      createTransactionRequestSchema.safeParse({ ...request, categoryAccountId: uuid() }).success,
    ).toBe(false)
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

describe('replaceTransactionRequestSchema', () => {
  const preset = () => ({
    id: uuid(),
    date: '2026-12-28',
    description: 'Corrected entry',
    preset: 'mine',
    amountMinor: 75,
    currency: 'ARS',
    fundingAccountId: uuid(),
    categoryAccountId: uuid(),
  })
  const accepts = (value: unknown) => replaceTransactionRequestSchema.safeParse(value).success

  it('accepts a preset or a corrected opening', () => {
    expect(accepts({ reversalId: uuid(), transaction: preset() })).toBe(true)
    expect(accepts({ reversalId: uuid(), transaction: manualTransaction() })).toBe(true)
  })

  it('rejects equal IDs, an instance link and unknown fields', () => {
    const transaction = preset()

    expect(accepts({ reversalId: transaction.id, transaction })).toBe(false)
    expect(
      accepts({
        reversalId: uuid(),
        transaction: { ...manualTransaction(), instanceId: uuid() },
      }),
    ).toBe(false)
    expect(accepts({ reversalId: uuid(), transaction, date: '2026-12-28' })).toBe(false)
  })
})

describe('transaction list response', () => {
  const entry = {
    id: '00000000-0000-4000-8000-000000000901',
    date: '2026-12-28',
    kind: 'reversal',
    description: 'Reversal',
    fxRate: null,
    fxSource: null,
    instanceId: null,
    reversesId: '00000000-0000-4000-8000-000000000900',
    reversedById: null,
    beforeOpening: null,
    finalized: true,
    createdBy: 'carlos@example.test',
    createdAt: '2026-12-28T12:00:00.000Z',
    postings: [
      { accountId: '00000000-0000-4000-8000-000000000001', amountMinor: -100, currency: 'ARS' },
    ],
    allocations: [{ currency: 'ARS', person: 'C', shareMinor: -50 }],
  }

  it('accepts entries as the API returns them', () => {
    expect(transactionListSchema.parse([entry])).toEqual([entry])
  })

  it('rejects an entry without its reversal link', () => {
    const { reversedById, ...incomplete } = entry
    void reversedById
    expect(transactionListSchema.safeParse([incomplete]).success).toBe(false)
  })
})

describe('entries dated on or before the opening', () => {
  const id = (value: number) => `00000000-0000-4000-8000-${String(value).padStart(12, '0')}`
  const base = { id: id(1), date: '2026-12-01', description: 'Old entry' }
  const preset = {
    ...base,
    preset: 'shared',
    amountMinor: 101,
    currency: 'ARS',
    fundingAccountId: id(2),
    categoryAccountId: id(3),
  }
  const manual = (extra: object) => ({
    ...base,
    kind: 'opening',
    postings: [{ accountId: id(2), amountMinor: 0, currency: 'ARS' }],
    allocations: [],
    ...extra,
  })
  const accepts = (value: unknown) => createTransactionRequestSchema.safeParse(value).success

  it('takes one of the two answers, or none', () => {
    expect(accepts(preset)).toBe(true)
    expect(accepts({ ...preset, beforeOpening: 'included' })).toBe(true)
    expect(accepts({ ...preset, beforeOpening: 'maybe' })).toBe(false)
  })

  it('needs the opening a forgotten entry was missing from, and only then', () => {
    expect(accepts({ ...preset, beforeOpening: 'forgotten', openingId: id(8) })).toBe(true)
    expect(accepts({ ...preset, beforeOpening: 'forgotten' })).toBe(false)
    expect(accepts({ ...preset, beforeOpening: 'included', openingId: id(8) })).toBe(false)
    expect(accepts({ ...preset, openingId: id(8) })).toBe(false)
  })

  it('refuses an answer on an opening, and a bill link sent by hand', () => {
    expect(accepts(manual({}))).toBe(true)
    expect(accepts(manual({ beforeOpening: 'included' }))).toBe(false)
    expect(accepts(manual({ instanceId: id(9) }))).toBe(false)
  })
})
