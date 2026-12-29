import { env } from 'cloudflare:workers'
import { describe, expect, it } from 'vitest'
import { balancesResponseSchema } from '@finance-wolf/shared'
import { app } from './app'

const actorEmail = 'carlos@example.test'
const testBindings = {
  ...env,
  ENVIRONMENT: 'development',
  DEV_AUTH_EMAIL: actorEmail,
  MEMBERS: JSON.stringify({ [actorEmail]: 'C' }),
}

async function accountId(code: string): Promise<string> {
  const row = await env.DB.prepare('SELECT id FROM account WHERE code = ?')
    .bind(code)
    .first<{ id: string }>()
  if (!row) throw new Error(`Missing seeded account ${code}`)
  return row.id
}

async function getBalances() {
  const response = await app.request('/api/balances', {}, testBindings)
  const parsed = balancesResponseSchema.safeParse(await response.json())
  if (!parsed.success) throw new Error(`Invalid balances response: ${parsed.error.message}`)
  return { response, balances: parsed.data }
}

async function createTransaction(options: {
  amountMinor: number
  assetCode: string
  categoryCode: string
  allocations: { person: 'C' | 'D'; shareMinor: number }[]
}) {
  const id = crypto.randomUUID()
  return app.request(
    '/api/transactions',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        id,
        date: '2026-12-28',
        kind: 'expense',
        description: 'Balance route test',
        postings: [
          {
            accountId: await accountId(options.categoryCode),
            amountMinor: options.amountMinor,
            currency: 'ARS',
          },
          {
            accountId: await accountId(options.assetCode),
            amountMinor: -options.amountMinor,
            currency: 'ARS',
          },
        ],
        allocations: (['C', 'D'] as const).map((person) => ({
          currency: 'ARS',
          person,
          shareMinor:
            options.allocations.find((allocation) => allocation.person === person)?.shareMinor ?? 0,
        })),
      }),
    },
    testBindings,
  )
}

function minorFor(
  amounts: { currency: string; minor: number }[],
  currency: string,
): number | undefined {
  return amounts.find((amount) => amount.currency === currency)?.minor
}

function accountMinor(
  balances: { accounts: { code: string; minor: number | null }[] },
  code: string,
): number | undefined {
  return balances.accounts.find((account) => account.code === code)?.minor ?? undefined
}

describe('GET /api/balances', () => {
  it('returns balances, derived IOU, and reversal-safe odd-cent pool splits', async () => {
    const before = await getBalances()
    expect(before.response.status).toBe(200)
    expect(before.balances.provisional).toBe(true)
    expect(new Set(before.balances.iou.map(({ currency }) => currency))).toEqual(
      new Set(['ARS', 'USD', 'EUR']),
    )
    expect(minorFor(before.balances.iou, 'EUR')).toBe(0)
    expect(minorFor(before.balances.pool, 'EUR')).toBe(0)
    expect(accountMinor(before.balances, 'C:Unreconciled:EUR')).toBe(0)

    const poolExpense = await createTransaction({
      amountMinor: 5,
      assetCode: 'P:BancoNacion:ARS',
      categoryCode: 'C:Personal:Other',
      allocations: [{ person: 'D', shareMinor: 5 }],
    })
    expect(poolExpense.status).toBe(201)

    const personalExpense = await createTransaction({
      amountMinor: 7,
      assetCode: 'C:Galicia:ARS',
      categoryCode: 'C:ARBA',
      allocations: [{ person: 'C', shareMinor: 7 }],
    })
    expect(personalExpense.status).toBe(201)

    const afterWrites = await getBalances()
    expect(afterWrites.response.status).toBe(200)
    expect(minorFor(afterWrites.balances.iou, 'ARS')).toBe(
      (minorFor(before.balances.iou, 'ARS') ?? 0) + 3,
    )
    expect(minorFor(afterWrites.balances.pool, 'ARS')).toBe(
      (minorFor(before.balances.pool, 'ARS') ?? 0) - 5,
    )
    expect(accountMinor(afterWrites.balances, 'P:BancoNacion:ARS')).toBe(
      (accountMinor(before.balances, 'P:BancoNacion:ARS') ?? 0) - 5,
    )
    expect(accountMinor(afterWrites.balances, 'C:Galicia:ARS')).toBe(
      (accountMinor(before.balances, 'C:Galicia:ARS') ?? 0) - 7,
    )

    const poolTransaction = (await poolExpense.json()) as { id: string }
    const personalTransaction = (await personalExpense.json()) as { id: string }
    for (const id of [poolTransaction.id, personalTransaction.id]) {
      const response = await app.request(
        `/api/transactions/${id}/reverse`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ id: crypto.randomUUID(), date: '2026-12-28' }),
        },
        testBindings,
      )
      expect(response.status).toBe(201)
    }

    const afterReversals = await getBalances()
    expect(afterReversals.response.status).toBe(200)
    expect(minorFor(afterReversals.balances.iou, 'ARS')).toBe(minorFor(before.balances.iou, 'ARS'))
    expect(minorFor(afterReversals.balances.pool, 'ARS')).toBe(
      minorFor(before.balances.pool, 'ARS'),
    )
    expect(accountMinor(afterReversals.balances, 'P:BancoNacion:ARS')).toBe(
      accountMinor(before.balances, 'P:BancoNacion:ARS'),
    )
    expect(accountMinor(afterReversals.balances, 'C:Galicia:ARS')).toBe(
      accountMinor(before.balances, 'C:Galicia:ARS'),
    )
  })

  it('ignores postings belonging to unfinalized transactions', async () => {
    const before = await getBalances()
    const draftId = crypto.randomUUID()
    const assetId = await accountId('P:BancoNacion:ARS')
    await env.DB.prepare(
      `INSERT INTO txn (id, date, kind, description, finalized, created_by, created_at)
       VALUES (?, '2026-12-28', 'expense', 'Draft balance test', 0, ?, '2026-12-28T00:00:00.000Z')`,
    )
      .bind(draftId, actorEmail)
      .run()
    await env.DB.prepare(
      `INSERT INTO posting (txn_id, account_id, amount_minor, currency)
       VALUES (?, ?, -999, 'ARS')`,
    )
      .bind(draftId, assetId)
      .run()

    const after = await getBalances()
    expect(after.response.status).toBe(200)
    expect(minorFor(after.balances.pool, 'ARS')).toBe(minorFor(before.balances.pool, 'ARS'))
    expect(accountMinor(after.balances, 'P:BancoNacion:ARS')).toBe(
      accountMinor(before.balances, 'P:BancoNacion:ARS'),
    )
  })

  it('marks balances reconciled only when the app metadata flag is true', async () => {
    const previous = await env.DB.prepare(
      "SELECT value FROM app_meta WHERE key = 'balances_reconciled'",
    ).first<{ value: string }>()
    await env.DB.prepare(
      "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('balances_reconciled', 'true')",
    ).run()

    try {
      const result = await getBalances()
      expect(result.balances.provisional).toBe(false)
    } finally {
      if (previous) {
        await env.DB.prepare(
          "INSERT OR REPLACE INTO app_meta (key, value) VALUES ('balances_reconciled', ?)",
        )
          .bind(previous.value)
          .run()
      } else {
        await env.DB.prepare("DELETE FROM app_meta WHERE key = 'balances_reconciled'").run()
      }
    }
  })

  it('returns a balance per person that moves with the pool and the debt', async () => {
    const before = await getBalances()
    const response = await createTransaction({
      amountMinor: 5,
      assetCode: 'P:BancoNacion:ARS',
      categoryCode: 'C:Personal:Other',
      allocations: [{ person: 'D', shareMinor: 5 }],
    })
    expect(response.status).toBe(201)
    const after = await getBalances()

    const person = (balances: typeof after.balances, who: 'C' | 'D') =>
      balances.people.find((b) => b.person === who && b.currency === 'ARS')?.minor ?? 0
    // The pool pays 5 for Daniela alone: Carlos keeps the same, Daniela has 5 less.
    const poolAfter = minorFor(after.balances.pool, 'ARS') ?? 0
    const poolBefore = minorFor(before.balances.pool, 'ARS') ?? 0
    expect(poolAfter).toBe(poolBefore - 5)
    expect(person(after.balances, 'C') + person(after.balances, 'D')).toBe(poolAfter)
    expect(
      Math.abs(person(after.balances, 'C') - person(before.balances, 'C')),
    ).toBeLessThanOrEqual(1)
  })
})
