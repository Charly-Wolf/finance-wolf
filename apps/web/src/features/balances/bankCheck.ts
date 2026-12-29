import {
  bankDifference,
  differencePreset,
  type BalancesResponse,
  type BankCheck,
} from '@finance-wolf/shared'
import type { Account } from '../../lib/api'
import type { MovementValues } from '../../lib/quickAdd'

export type CheckedAccount = BalancesResponse['accounts'][number] & { minor: number }

/**
 * The movement that explains a difference, for the user to review and save. The category or concept
 * is blank when it was archived, so the form asks for another one.
 */
export function differenceMovement(
  account: CheckedAccount,
  check: BankCheck,
  accounts: readonly Account[],
  description: string,
): MovementValues | undefined {
  const { currency } = account
  const difference = bankDifference(check)
  const preset = differencePreset(account, difference)
  if (!preset) return undefined
  const idOf = (code: string) =>
    accounts.find((candidate) => candidate.code === code && !candidate.archived)?.id ?? ''
  const suffix = currency === 'ARS' ? '' : `:${currency}`
  const common = {
    date: check.date,
    description,
    amountMinor: Math.abs(difference),
    currency,
  }
  return preset === 'shared-income'
    ? {
        ...common,
        preset,
        receivingAccountId: account.id,
        incomeAccountId: idOf(`P:BankInterest${suffix}`),
      }
    : {
        ...common,
        preset,
        fundingAccountId: account.id,
        categoryAccountId: idOf(`Expense:BankFees${suffix}`),
      }
}
