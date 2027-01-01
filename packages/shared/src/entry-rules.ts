import {
  buildOpening,
  calculateIouDeltas,
  deriveFxRate,
  type AccountOwner,
  type LedgerAccount,
  type LedgerTransaction,
  type TransactionPresetInput,
} from './ledger'
import type { Currency } from './money'

/**
 * What a new entry has to satisfy beyond balancing. Reversals are not checked here, so entries
 * written before these rules can still be voided.
 */

export type CodedAccount = LedgerAccount & { readonly code: string }

const currencies: Currency[] = ['ARS', 'USD', 'EUR']

function accountsMatch(
  input: TransactionPresetInput,
  accounts: ReadonlyMap<string, CodedAccount>,
): boolean {
  const owner = (id: string): AccountOwner | undefined => {
    const account = accounts.get(id)
    return account?.kind === 'asset' ? account.owner : undefined
  }
  const isKind = (id: string, kind: LedgerAccount['kind']) => accounts.get(id)?.kind === kind

  switch (input.preset) {
    case 'mine':
    case 'hers':
    case 'shared':
      return (
        owner(input.fundingAccountId) !== undefined && isKind(input.categoryAccountId, 'expense')
      )
    case 'shared-income':
      return (
        owner(input.receivingAccountId) !== undefined &&
        isKind(input.incomeAccountId, 'income') &&
        accounts.get(input.incomeAccountId)?.code.startsWith('P:') === true
      )
    case 'pool-to-me':
    case 'pool-to-her':
      return (
        owner(input.poolAccountId) === 'P' &&
        owner(input.recipientAccountId) === (input.preset === 'pool-to-me' ? 'C' : 'D')
      )
    case 'settlement': {
      const from = owner(input.fromAccountId)
      const to = owner(input.toAccountId)
      // From the pool only half of it pays: the other half was already the receiver's (D28).
      return (
        (to === 'C' && from !== 'C' && from !== undefined) ||
        (to === 'D' && from !== 'D' && from !== undefined)
      )
    }
    case 'usd-half':
    case 'usd-carlos':
    case 'usd-daniela':
      return (
        owner(input.poolArsAccountId) === 'P' &&
        (input.preset === 'usd-daniela' || owner(input.carlosUsdAccountId) === 'C') &&
        (input.preset === 'usd-carlos' || owner(input.danielaUsdAccountId) === 'D') &&
        isKind(input.fxArsAccountId, 'fx') &&
        isKind(input.fxUsdAccountId, 'fx')
      )
    case 'usd-carlos-rest-daniela':
      return (
        owner(input.poolArsAccountId) === 'P' &&
        owner(input.danielaArsAccountId) === 'D' &&
        owner(input.carlosUsdAccountId) === 'C' &&
        isKind(input.fxArsAccountId, 'fx') &&
        isKind(input.fxUsdAccountId, 'fx')
      )
  }
}

/** Why a preset cannot be entered, or undefined. Currencies are `validateTransaction`'s job. */
export function presetProblem(
  input: TransactionPresetInput,
  fxRate: string | undefined,
  accounts: ReadonlyMap<string, CodedAccount>,
): string | undefined {
  const amounts = 'amountMinor' in input ? [input.amountMinor] : [input.arsMinor, input.usdMinor]
  if (!amounts.every((minor) => minor > 0)) return 'Amounts must be greater than zero'
  if ('withdrawnMinor' in input && input.arsMinor >= input.withdrawnMinor) {
    return 'The pesos used must be less than the pesos withdrawn'
  }
  if ('arsMinor' in input && fxRate !== deriveFxRate(input.arsMinor, input.usdMinor)) {
    return 'The FX rate does not match the amounts'
  }
  return accountsMatch(input, accounts) ? undefined : 'The accounts do not match the preset'
}

function fingerprint({ postings, allocations }: LedgerTransaction): string {
  return JSON.stringify([
    postings.map((p) => `${p.accountId}|${p.currency}|${p.amountMinor}`).sort(),
    allocations.map((a) => `${a.currency}|${a.person}|${a.shareMinor}`).sort(),
  ])
}

/**
 * An opening states balances and a debt; it is accepted only as `buildOpening` encodes them.
 * The transaction must already pass `validateTransaction`.
 */
export function openingProblem(
  transaction: LedgerTransaction,
  accounts: ReadonlyMap<string, CodedAccount>,
): string | undefined {
  const refused = 'The opening is not the one its balances and debt make'
  const equityAccountIds: Partial<Record<Currency, string>> = {}
  for (const currency of currencies) {
    const equity = [...accounts.values()].find(
      (account) => account.code === `Equity:Opening:${currency}`,
    )
    if (equity) equityAccountIds[currency] = equity.id
  }
  const balances = transaction.postings.filter(
    ({ accountId }) => accounts.get(accountId)?.kind === 'asset',
  )
  const iou = calculateIouDeltas(transaction, accounts)
  try {
    const expected = buildOpening({ balances, iou, equityAccountIds }, accounts)
    return fingerprint(expected) === fingerprint(transaction) ? undefined : refused
  } catch {
    // A negative or repeated balance.
    return refused
  }
}
