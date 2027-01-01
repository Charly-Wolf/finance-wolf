import { parseMovement, type ParsedMovement, type Person } from '@finance-wolf/shared'
import type { Account } from '../../lib/api'
import type { Prefill } from '../../lib/prefill'

/** The fields of the forms that a message fills, or undefined if it holds no movement. */
export function readMessage(
  message: string,
  today: string,
  author: Person,
  accounts: readonly Account[],
): Prefill | undefined {
  // Only what the forms offer the writer.
  const offered = accounts.filter(
    (account) => !account.category?.usedBy || account.category.usedBy === author,
  )
  const parsed = parseMovement(message, {
    today,
    author,
    accounts: offered.map((account) => ({
      ...account,
      name: account.category?.name ?? account.concept?.name,
    })),
  })
  return parsed && prefillOf(parsed, offered)
}

const ownerOf = { C: 'carlos', D: 'daniela', both: 'half' } as const

function prefillOf(parsed: ParsedMovement, accounts: readonly Account[]): Prefill {
  const { date, currency, forWhom, accountId, categoryAccountId, doubtful } = parsed
  const common = {
    date,
    currency,
    doubtfulAmount: doubtful.includes('amount'),
    doubtfulCategory: doubtful.includes('category'),
  }
  if (parsed.kind === 'fx') {
    return {
      ...common,
      kind: 'usd',
      usdMinor: parsed.usdMinor,
      arsMinor: parsed.arsMinor,
      withdrawnMinor: parsed.withdrawnMinor,
      owner: forWhom && ownerOf[forWhom],
      doubtfulRate: doubtful.includes('rate'),
    }
  }
  const amountMinor = parsed.amountMinor
  if (parsed.kind === 'income') {
    return {
      ...common,
      kind: 'income',
      amountMinor,
      receivingAccountId: accountId,
      categoryAccountId,
    }
  }
  if (parsed.kind === 'transfer') {
    // The account named is the one it leaves if it is the common one, or else the one it reaches.
    const fromPool = accounts.find((account) => account.id === accountId)?.owner === 'P'
    return {
      ...common,
      kind: 'draw',
      amountMinor,
      preset: forWhom === 'C' ? 'pool-to-me' : forWhom === 'D' ? 'pool-to-her' : undefined,
      poolAccountId: fromPool ? accountId : undefined,
      recipientAccountId: fromPool ? undefined : accountId,
    }
  }
  return {
    ...common,
    kind: 'expense',
    amountMinor,
    preset: forWhom && ({ C: 'mine', D: 'hers', both: 'shared' } as const)[forWhom],
    fundingAccountId: accountId,
    categoryAccountId,
  }
}
