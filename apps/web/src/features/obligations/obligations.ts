import {
  calculateIouDeltas,
  type AccountOwner,
  type Currency,
  type LedgerAccount,
  type PayObligationRequest,
} from '@finance-wolf/shared'
import { parseAmountMinor } from '../../lib/money'

type PaymentFields = {
  principal: string
  interest: string
  extra: string
  C: number
  D: number
}

export function allocationToRequest(
  fields: PaymentFields,
): Pick<PayObligationRequest, 'amounts' | 'allocations'> {
  const amounts = (['principal', 'interest', 'extra'] as const).flatMap((kind) => {
    const amountMinor = parseAmountMinor(fields[kind])
    return amountMinor === undefined ? [] : [{ kind, amountMinor }]
  })
  return {
    amounts,
    allocations: [
      { person: 'C', shareMinor: fields.C },
      { person: 'D', shareMinor: fields.D },
    ],
  }
}

export function validatePaymentAmounts(
  principal: string,
  interest: string,
  extra: string,
  allocations: PayObligationRequest['allocations'],
): boolean {
  const { amounts } = allocationToRequest({
    principal,
    interest,
    extra,
    C: 0,
    D: 0,
  })
  const total = amounts.reduce((sum, amount) => sum + amount.amountMinor, 0)
  const allocated = allocations.reduce((sum, allocation) => sum + allocation.shareMinor, 0)
  return amounts.length > 0 && total === allocated
}

export function parseShareMinor(value: string): number | undefined {
  if (/^(0([.,]0{1,2})?)?$/.test(value.trim())) return 0
  return parseAmountMinor(value)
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
  try {
    return calculateIouDeltas(
      {
        postings: [
          { accountId: expense.id, amountMinor: total, currency },
          { accountId: funding.id, amountMinor: -total, currency },
        ],
        allocations: payment.allocations.map((allocation) => ({ ...allocation, currency })),
      },
      accounts,
    )[currency]
  } catch {
    return undefined
  }
}
