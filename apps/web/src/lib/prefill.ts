import type { Currency } from '@finance-wolf/shared'
import type { QuickAddPreset, UsdOwner } from './quickAdd'

/** What a message said, as the entry forms take it. What it left out stays undefined. */
export type Prefill = {
  kind: 'expense' | 'income' | 'draw' | 'usd'
  currency?: Currency | undefined
  date?: string | undefined
  amountMinor?: number | undefined
  /** Whose the expense is, or who receives a transfer. */
  preset?: QuickAddPreset | undefined
  /** Where an expense was paid from, an income went, or a transfer left from. */
  fundingAccountId?: string | undefined
  receivingAccountId?: string | undefined
  poolAccountId?: string | undefined
  recipientAccountId?: string | undefined
  categoryAccountId?: string | undefined
  usdMinor?: number | undefined
  arsMinor?: number | undefined
  /** Pesos withdrawn to buy dollars. */
  withdrawnMinor?: number | undefined
  owner?: UsdOwner | undefined
  /** More than one amount could be meant. */
  doubtfulAmount?: boolean
  doubtfulCategory?: boolean
  /** The amounts and the rate said do not match. */
  doubtfulRate?: boolean
}
