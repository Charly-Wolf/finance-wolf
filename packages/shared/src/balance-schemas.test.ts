import { describe, expect, it } from 'vitest'
import { balancesResponseSchema } from './balance-schemas'

describe('balancesResponseSchema', () => {
  it('accepts provisional balances for each currency and asset account', () => {
    const result = balancesResponseSchema.safeParse({
      provisional: true,
      iou: [{ currency: 'ARS', minor: 250 }],
      pool: [{ currency: 'ARS', minor: 500 }],
      people: [{ person: 'D', currency: 'ARS', minor: -5, poolMinor: 245, ownMinor: 0 }],
      accounts: [
        {
          id: 'account-id',
          code: 'P:BancoNacion:ARS',
          owner: 'P',
          currency: 'ARS',
          minor: 500,
        },
      ],
    })

    expect(result.success).toBe(true)
  })

  it('rejects fractional minor units and non-asset owners', () => {
    const result = balancesResponseSchema.safeParse({
      provisional: false,
      iou: [{ currency: 'ARS', minor: 1.5 }],
      pool: [],
      accounts: [
        {
          id: 'account-id',
          code: 'C:Galicia:ARS',
          owner: null,
          currency: 'ARS',
          minor: 0,
        },
      ],
    })

    expect(result.success).toBe(false)
  })
})
