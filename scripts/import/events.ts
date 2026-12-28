// The canonical event every tab is read into.
import { createHash } from 'node:crypto'
import type { Currency, Person } from '../../packages/shared/src/ledger.ts'
import { fold, type SplitFormula } from './normalize.ts'

export type EventStatus = 'ready' | 'open' | 'skipped' | 'unresolved'

export interface ImportEvent {
  id: string
  source: { tab: string; row: number }
  status: EventStatus
  /** Dollars bought: no expense account applies. */
  kind?: 'usd-purchase' | undefined
  reasons: string[]
  flags: string[]
  concept: string
  currency: Currency
  period?: string | undefined
  dueDate?: string | undefined
  paidDate?: string | undefined
  amountMinor?: number | undefined
  /** Arrears: the two parts of `amountMinor`. */
  principalMinor?: number | undefined
  interestMinor?: number | undefined
  responsible?: Person | undefined
  payer?: Person | undefined
  expenseAccountCode?: string | undefined
  fundingAccountCode?: string | undefined
  split?: SplitFormula | undefined
  note?: string | undefined
  /** IOU tabs and worksheets: what the row changes in Daniela's debt to Carlos, as the sheet has it. */
  iouMinor?: number | undefined
  /** IOU tabs: the Sierra rows the amount is calculated from. */
  sierraRows?: number[] | undefined
  /** The mapped cells as text, to review what was read. */
  raw: Partial<Record<string, string>>
}

export const flagWords = ['FALTA COMPROBANTE', 'CHEQUEAR', 'AGREGAR']

export const flagsIn = (texts: readonly (string | undefined)[]) => {
  const everything = fold(texts.join(' '))
  return flagWords.filter((word) => everything.includes(fold(word)))
}

/** Ids keyed by content, so inserting a row does not rename the ones below it. */
export function eventIds() {
  const seen = new Map<string, number>()
  return (content: readonly unknown[]): string => {
    const key = JSON.stringify(content)
    const ordinal = seen.get(key) ?? 0
    seen.set(key, ordinal + 1)
    return createHash('sha256').update(`${key}#${ordinal}`).digest('hex').slice(0, 32)
  }
}
