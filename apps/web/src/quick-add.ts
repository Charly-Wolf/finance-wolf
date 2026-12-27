import type { Currency, PresetTransactionRequest } from '@finance-wolf/shared'

export type QuickAddPreset = 'mine' | 'hers' | 'shared' | 'pool-to-me' | 'pool-to-her'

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

export function parseAmountMinor(value: string): number | undefined {
  const match = /^(0|[1-9]\d*)(?:[.,](\d{1,2}))?$/.exec(value.trim())
  if (!match) return undefined

  const wholeText = match[1]
  if (!wholeText) return undefined
  const whole = BigInt(wholeText)
  const fraction = match[2]?.padEnd(2, '0') ?? '00'
  const minor = whole * 100n + BigInt(fraction)
  if (minor <= 0n || minor > BigInt(Number.MAX_SAFE_INTEGER)) return undefined
  return Number(minor)
}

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
