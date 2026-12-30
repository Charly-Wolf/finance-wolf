import { splitPoolAmount, type AccountOwner, type Person } from './ledger'
import type { Currency } from './money'

export interface PersonBalanceAccount {
  readonly code: string
  readonly owner: AccountOwner
  readonly currency: Currency
  readonly minor: number
}

export interface PersonBalance {
  readonly person: Person
  readonly currency: Currency
  /** Their half of the pool. */
  readonly poolMinor: number
  /** What they hold themselves in the common money. */
  readonly ownMinor: number
  /** Both of them, plus or minus the debt. */
  readonly minor: number
}

const currencies: Currency[] = ['ARS', 'EUR', 'USD']

/**
 * One person's own dollars are part of the common money. The `BancoNacion` in the code is only a
 * name: they are spread over accounts of Daniela's.
 */
export function isOwnCommonAccount(account: {
  readonly code: string
  readonly owner: AccountOwner | null
}): boolean {
  return account.owner !== 'P' && account.code.startsWith(`${account.owner}:BancoNacion:USD:`)
}

function sum(amounts: readonly number[]): number {
  return amounts.reduce((total, amount) => {
    const next = total + amount
    if (!Number.isSafeInteger(next)) throw new Error('Balance exceeds safe integer range')
    return next
  }, 0)
}

/**
 * `B = own common accounts + half the pool ± IOU` per currency (technical plan §1.2). The two
 * balances always add up to the common money.
 */
export function calculatePersonBalances(
  accounts: readonly PersonBalanceAccount[],
  iou: readonly { readonly currency: Currency; readonly minor: number }[],
): PersonBalance[] {
  return currencies.flatMap((currency) => {
    const held = accounts.filter((account) => account.currency === currency)
    const pool = splitPoolAmount(
      sum(held.filter((account) => account.owner === 'P').map((account) => account.minor)),
    )
    const debt = sum(iou.filter((row) => row.currency === currency).map((row) => row.minor))
    const balance = (person: Person, poolMinor: number, debtMinor: number) => {
      const ownMinor = sum(
        held
          .filter((account) => account.owner === person && isOwnCommonAccount(account))
          .map((account) => account.minor),
      )
      const minor = sum([ownMinor, poolMinor, debtMinor])
      return { person, currency, poolMinor, ownMinor, minor }
    }

    return [balance('C', pool.carlosMinor, debt), balance('D', pool.sisterMinor, -debt)]
  })
}
