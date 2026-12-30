import { z } from 'zod'
import type { AccountOwner, Person } from './ledger'
import { isOwnCommonAccount } from './person-balances'
import { isPrivateAccount } from './privacy'
import type { BankCheckDays } from './settings'
import { dateOnlySchema } from './transaction-schemas'

type CheckedAccount = { readonly code: string; readonly owner: AccountOwner | null }

/** Whose common money the account holds: the pool, one of them, or null for any other account. */
export function bankCheckPart(account: CheckedAccount): AccountOwner | null {
  if (account.code === 'P:BancoNacion:ARS') return 'P'
  return isOwnCommonAccount(account) ? account.owner : null
}

/** `freshDays` is how long a match against the bank stays good, as chosen in the settings. */
export function isOldBankCheck(daysAgo: number, freshDays: BankCheckDays): boolean {
  return freshDays !== null && daysAgo > freshDays
}

/**
 * What `viewer` can check: pesos against the common account, dollars per person, against what each
 * one holds (design D27), and Carlos's everyday accounts, which only exist for Carlos (D23).
 */
export function isBankCheckAccount(account: CheckedAccount, viewer: Person): boolean {
  if (isPrivateAccount(account.code)) return viewer === 'C'
  return bankCheckPart(account) !== null
}

/** What the bank has over the app; negative when it has less. */
export function bankDifference(check: {
  readonly bankMinor: number
  readonly appMinor: number
}): number {
  return check.bankMinor - check.appMinor
}

/**
 * How a difference is recorded without changing the debt, or undefined when there is nothing to
 * offer. Income is always 50/50, so extra dollars of one person cannot be recorded yet.
 */
export function differencePreset(
  account: CheckedAccount,
  difference: number,
): 'shared-income' | 'shared' | 'mine' | 'hers' | undefined {
  if (difference === 0) return undefined
  if (account.owner === 'P') return difference > 0 ? 'shared-income' : 'shared'
  if (difference > 0) return undefined
  return account.owner === 'C' ? 'mine' : 'hers'
}

const safeIntegerSchema = z.number().refine(Number.isSafeInteger, 'Expected a safe integer')

export const createBankCheckSchema = z
  .object({
    id: z.string().uuid(),
    accountId: z.string().uuid(),
    bankMinor: safeIntegerSchema.refine((minor) => minor >= 0, 'Expected zero or more'),
  })
  .strict()

export const bankCheckSchema = z.object({
  id: z.string().uuid(),
  accountId: z.string().uuid(),
  date: dateOnlySchema,
  bankMinor: safeIntegerSchema,
  /** The balance of the app at that moment. */
  appMinor: safeIntegerSchema,
})

/** The last check of each account that has one. */
export const bankCheckListSchema = z.array(
  bankCheckSchema.extend({
    /** The last day both agreed. */
    matchedOn: dateOnlySchema.nullable(),
    /** `bankCheckPart` of the account. */
    part: z.enum(['P', 'C', 'D']).nullable(),
  }),
)

export type CreateBankCheckRequest = z.infer<typeof createBankCheckSchema>
export type BankCheck = z.infer<typeof bankCheckSchema>
export type LastBankCheck = z.infer<typeof bankCheckListSchema>[number]
