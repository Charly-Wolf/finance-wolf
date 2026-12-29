import type { BalancesResponse } from '@finance-wolf/shared'

/** A balances answer where Daniela owes some euros. */
export const euroDebt: BalancesResponse = {
  provisional: false,
  iou: [{ currency: 'EUR', minor: 100 }],
  pool: [],
  accounts: [],
  people: [],
}
