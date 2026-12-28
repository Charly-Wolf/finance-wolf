import {
  buildPreset,
  calculateIouDeltas,
  type AccountOwner,
  type Currency,
  type IouDeltas,
  type LedgerAccount,
  type LedgerTransaction,
  type NonAssetAccountKind,
  type PayObligationRequest,
  type TransactionPresetInput,
} from '@finance-wolf/shared'

type EffectAccount = {
  id: string
  kind: 'asset' | NonAssetAccountKind
  owner: AccountOwner | null
  currency: Currency
}

function iouDelta(
  transaction: LedgerTransaction,
  accounts: ReadonlyMap<string, LedgerAccount>,
  currency: Currency,
): number | undefined {
  try {
    return calculateIouDeltas(transaction, accounts)[currency]
  } catch {
    return undefined
  }
}

/** Change in what Daniela owes Carlos, or undefined while the payment does not add up. */
export function paymentIouDelta(
  funding: { id: string; owner: AccountOwner; currency: Currency },
  payment: Pick<PayObligationRequest, 'amounts' | 'allocations'>,
): number | undefined {
  const { currency } = funding
  // The API knows the real expense account; its identity does not change the IOU.
  const expense: LedgerAccount = { id: 'expense', currency, kind: 'expense' }
  const accounts = new Map<string, LedgerAccount>([
    [funding.id, { ...funding, kind: 'asset' }],
    [expense.id, expense],
  ])
  const total = payment.amounts.reduce((sum, { amountMinor }) => sum + amountMinor, 0)
  return iouDelta(
    {
      postings: [
        { accountId: expense.id, amountMinor: total, currency },
        { accountId: funding.id, amountMinor: -total, currency },
      ],
      allocations: payment.allocations.map((allocation) => ({ ...allocation, currency })),
    },
    accounts,
    currency,
  )
}

/**
 * Same change for a preset movement, or undefined while an account is missing.
 * A dollar purchase answers in pesos: its dollar legs never change the debt.
 */
export function presetIouDelta(
  input: TransactionPresetInput,
  accounts: readonly EffectAccount[],
): number | undefined {
  const currency = 'currency' in input ? input.currency : 'ARS'
  return iouDelta(buildPreset(input), toLedgerAccounts(accounts), currency)
}

export function toLedgerAccounts(accounts: readonly EffectAccount[]): Map<string, LedgerAccount> {
  const ledgerAccounts = new Map<string, LedgerAccount>()
  for (const { id, kind, owner, currency } of accounts) {
    if (kind !== 'asset') ledgerAccounts.set(id, { id, kind, currency })
    else if (owner) ledgerAccounts.set(id, { id, kind, owner, currency })
  }
  return ledgerAccounts
}

/** Change per currency that a stored entry made. Pass archived accounts too. */
export function transactionIouDeltas(
  transaction: LedgerTransaction,
  accounts: readonly EffectAccount[],
): IouDeltas | undefined {
  try {
    return calculateIouDeltas(transaction, toLedgerAccounts(accounts))
  } catch {
    return undefined
  }
}
