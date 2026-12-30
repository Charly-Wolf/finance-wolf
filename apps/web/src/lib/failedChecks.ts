import { bankDifference, type AccountOwner, type LastBankCheck } from '@finance-wolf/shared'

/** The day of the last check of each part of the common money that did not match the bank. */
export type FailedChecks = Partial<Record<AccountOwner, string>>

export function failedChecks(checks: readonly LastBankCheck[] | null): FailedChecks {
  const failed: FailedChecks = {}
  for (const check of checks ?? []) {
    if (check.part && bankDifference(check) !== 0) failed[check.part] = check.date
  }
  return failed
}
