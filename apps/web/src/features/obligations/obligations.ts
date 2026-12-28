import type { PayObligationRequest } from '@finance-wolf/shared'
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

/** What the payment adds up to, or undefined while it cannot be read. */
export function paymentTotalMinor(
  principal: string,
  interest: string,
  extra: string,
): number | undefined {
  if (parseAmountMinor(principal) === undefined) return undefined
  if ([interest, extra].some((value) => parseShareMinor(value) === undefined)) return undefined
  const { amounts } = allocationToRequest({ principal, interest, extra, C: 0, D: 0 })
  return amounts.reduce((sum, amount) => sum + amount.amountMinor, 0)
}

export function parseShareMinor(value: string): number | undefined {
  if (/^(0([.,]0{1,2})?)?$/.test(value.trim())) return 0
  return parseAmountMinor(value)
}
