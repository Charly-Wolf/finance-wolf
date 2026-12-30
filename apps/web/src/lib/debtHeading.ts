import type { BalancesResponse } from '@finance-wolf/shared'

/** The heading of the debt names pesos while they are the only debt; with another one each amount says its own. */
export function debtHeadingKey(iou: BalancesResponse['iou']): string {
  const others = iou.some(({ currency, minor }) => currency !== 'ARS' && minor !== 0)
  return others ? 'balances.debtHeading' : 'balances.debtHeadingPesos'
}
