import type { Currency, PresetTransactionRequest } from '@finance-wolf/shared'

export type QuickAddPreset =
  'mine' | 'hers' | 'shared' | 'pool-to-me' | 'pool-to-her' | 'shared-income'

type QuickAddBase = {
  id: string
  date: string
  description: string
  amountMinor: number
  currency: Currency
}

export type QuickAddPresetInput =
  | (QuickAddBase & {
      preset: 'mine' | 'hers' | 'shared'
      fundingAccountId: string
      categoryAccountId: string
    })
  | (QuickAddBase & {
      preset: 'pool-to-me' | 'pool-to-her'
      poolAccountId: string
      recipientAccountId: string
    })
  | (QuickAddBase & {
      preset: 'shared-income'
      receivingAccountId: string
      incomeAccountId: string
    })

type WithoutId<T> = T extends unknown ? Omit<T, 'id'> : never
/** What the movement form reads: a preset input still without its ID. */
export type MovementValues = WithoutId<QuickAddPresetInput>

export function buildQuickAddPreset(input: QuickAddPresetInput): PresetTransactionRequest {
  if ('poolAccountId' in input) {
    return {
      id: input.id,
      date: input.date,
      description: input.description,
      preset: input.preset,
      amountMinor: input.amountMinor,
      currency: input.currency,
      poolAccountId: input.poolAccountId,
      recipientAccountId: input.recipientAccountId,
    }
  }

  if ('receivingAccountId' in input) {
    return {
      id: input.id,
      date: input.date,
      description: input.description,
      preset: input.preset,
      amountMinor: input.amountMinor,
      currency: input.currency,
      receivingAccountId: input.receivingAccountId,
      incomeAccountId: input.incomeAccountId,
    }
  }

  return {
    id: input.id,
    date: input.date,
    description: input.description,
    preset: input.preset,
    amountMinor: input.amountMinor,
    currency: input.currency,
    fundingAccountId: input.fundingAccountId,
    categoryAccountId: input.categoryAccountId,
  }
}
