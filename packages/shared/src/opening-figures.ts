import {
  buildOpening,
  calculateIouDeltas,
  type LedgerAccount,
  type LedgerTransaction,
  type OpeningInput,
} from './ledger'
import type { BeforeOpening } from './before-opening'
import type { Currency } from './money'

type Entry = LedgerTransaction & {
  readonly id: string
  readonly date: string
  readonly kind: string
  readonly reversedById: string | null
  /** As it is today (`beforeOpeningNow`). */
  readonly beforeOpening: BeforeOpening | null
}

export type OpeningFigures = {
  id: string
  date: string
  balances: { accountId: string; amountMinor: number }[]
  /** What Daniela owes Carlos; negative when Carlos owes Daniela. */
  iou: Partial<Record<Currency, number>>
}

const currencies: Currency[] = ['ARS', 'USD', 'EUR']

function figuresOf(
  transactions: readonly LedgerTransaction[],
  accounts: ReadonlyMap<string, LedgerAccount>,
): Pick<OpeningFigures, 'balances' | 'iou'> {
  const balances = new Map<string, number>()
  const iou: Record<Currency, number> = { ARS: 0, USD: 0, EUR: 0 }
  for (const transaction of transactions) {
    const deltas = calculateIouDeltas(transaction, accounts)
    for (const currency of currencies) iou[currency] += deltas[currency]
    for (const { accountId, amountMinor } of transaction.postings) {
      if (accounts.get(accountId)?.kind !== 'asset') continue
      balances.set(accountId, (balances.get(accountId) ?? 0) + amountMinor)
    }
  }
  return {
    balances: [...balances]
      .filter(([, amountMinor]) => amountMinor !== 0)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([accountId, amountMinor]) => ({ accountId, amountMinor })),
    iou: Object.fromEntries(currencies.filter((c) => iou[c] !== 0).map((c) => [c, iou[c]])),
  }
}

/**
 * What the live opening would have to state today: its own figures plus the entries that were
 * forgotten from it. A balance can come out below zero. Undefined without a live opening.
 */
export function currentOpeningFigures(
  entries: readonly Entry[],
  accounts: ReadonlyMap<string, LedgerAccount>,
): OpeningFigures | undefined {
  const opening = entries.find((entry) => entry.kind === 'opening' && entry.reversedById === null)
  if (!opening) return undefined
  const forgotten = entries.filter((entry) => entry.beforeOpening === 'forgotten')
  return {
    id: opening.id,
    date: opening.date,
    ...figuresOf([opening, ...forgotten], accounts),
  }
}

/** The opening with more balances declared and the same debt. */
export function addToOpening(
  opening: LedgerTransaction,
  added: OpeningInput['balances'],
  accounts: ReadonlyMap<string, LedgerAccount>,
  equityAccountIds: OpeningInput['equityAccountIds'],
): LedgerTransaction {
  const { balances, iou } = figuresOf([opening], accounts)
  return buildOpening({ balances: [...balances, ...added], iou, equityAccountIds }, accounts)
}
