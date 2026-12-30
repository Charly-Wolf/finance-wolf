import type { Currency, PresetTransactionRequest } from '@finance-wolf/shared'
import { openingAnswer, type OpeningAnswer } from '../../lib/quickAdd'

export type SettlementDirection = 'd-to-c' | 'c-to-d' | 'settled'

export type SettlementInput = OpeningAnswer & {
  id: string
  date: string
  description: string
  amountMinor: number
  currency: Currency
  iouMinor: number
  carlosAccountId: string
  danielaAccountId: string
  /** Set when the common account pays instead of the one who owes. */
  poolAccountId?: string | undefined
}

export function settlementDirection(iouMinor: number): SettlementDirection {
  if (iouMinor > 0) return 'd-to-c'
  if (iouMinor < 0) return 'c-to-d'
  return 'settled'
}

export function buildSettlementRequest(input: SettlementInput): PresetTransactionRequest {
  const direction = settlementDirection(input.iouMinor)
  if (direction === 'settled') throw new Error('A settled balance cannot be settled again')

  return {
    id: input.id,
    date: input.date,
    ...openingAnswer(input),
    description: input.description,
    preset: 'settlement',
    amountMinor: input.amountMinor,
    currency: input.currency,
    fromAccountId:
      input.poolAccountId ??
      (direction === 'd-to-c' ? input.danielaAccountId : input.carlosAccountId),
    toAccountId: direction === 'd-to-c' ? input.carlosAccountId : input.danielaAccountId,
  }
}
