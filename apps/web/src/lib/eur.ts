import type { BalancesResponse } from '@finance-wolf/shared'

/** Whether any money is held or owed in euros. */
export function hasEur({ iou, pool, accounts, people }: BalancesResponse): boolean {
  return [...iou, ...pool, ...accounts, ...people].some(
    ({ currency, minor }) => currency === 'EUR' && minor !== null && minor !== 0,
  )
}
