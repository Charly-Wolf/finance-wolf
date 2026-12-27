export type Currency = 'ARS' | 'USD' | 'EUR'

export interface Money {
  readonly minor: number
  readonly currency: Currency
}

export function money(minor: number, currency: Currency): Money {
  if (!Number.isSafeInteger(minor)) {
    throw new Error(`Money must be an integer number of minor units, got ${minor}`)
  }
  return { minor, currency }
}

export function addMoney(a: Money, b: Money): Money {
  if (a.currency !== b.currency) {
    throw new Error(`Cannot add different currency amounts: ${a.currency} and ${b.currency}`)
  }
  return money(a.minor + b.minor, a.currency)
}
