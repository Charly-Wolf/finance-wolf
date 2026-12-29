import { env } from 'cloudflare:workers'
import { describe, expect, it } from 'vitest'

const testDate = '2026-12-27'
const testActor = 'carlos@example.test'
const testInstant = '2026-12-27T12:00:00.000Z'

type AccountSeed = {
  code: string
  kind: 'asset' | 'income' | 'expense' | 'fx' | 'equity'
  owner: 'C' | 'D' | 'P' | null
  currency: 'ARS' | 'USD' | 'EUR'
}

const expectedAccounts: AccountSeed[] = [
  { code: 'C:ARBA', kind: 'expense', owner: null, currency: 'ARS' },
  { code: 'C:BancoNacion:USD:Carlos', kind: 'asset', owner: 'C', currency: 'USD' },
  { code: 'C:Ezeiza:Municipal', kind: 'expense', owner: null, currency: 'ARS' },
  { code: 'C:Galicia:ARS', kind: 'asset', owner: 'C', currency: 'ARS' },
  { code: 'C:Galicia:USD', kind: 'asset', owner: 'C', currency: 'USD' },
  { code: 'C:MercadoPago:ARS', kind: 'asset', owner: 'C', currency: 'ARS' },
  { code: 'C:MercadoPago:USD', kind: 'asset', owner: 'C', currency: 'USD' },
  { code: 'C:Personal:Other', kind: 'expense', owner: null, currency: 'ARS' },
  { code: 'C:Rent-Apartment', kind: 'income', owner: null, currency: 'ARS' },
  { code: 'C:Tax:Monotributo', kind: 'expense', owner: null, currency: 'ARS' },
  { code: 'C:Unreconciled:ARS', kind: 'asset', owner: 'C', currency: 'ARS' },
  { code: 'C:Unreconciled:EUR', kind: 'asset', owner: 'C', currency: 'EUR' },
  { code: 'C:Unreconciled:USD', kind: 'asset', owner: 'C', currency: 'USD' },
  { code: 'D:BancoNacion:USD:Daniela', kind: 'asset', owner: 'D', currency: 'USD' },
  { code: 'D:Personal:Other', kind: 'expense', owner: null, currency: 'ARS' },
  { code: 'D:Unreconciled:ARS', kind: 'asset', owner: 'D', currency: 'ARS' },
  { code: 'D:Unreconciled:EUR', kind: 'asset', owner: 'D', currency: 'EUR' },
  { code: 'D:Unreconciled:USD', kind: 'asset', owner: 'D', currency: 'USD' },
  { code: 'Equity:Opening:ARS', kind: 'equity', owner: null, currency: 'ARS' },
  { code: 'Equity:Opening:EUR', kind: 'equity', owner: null, currency: 'EUR' },
  { code: 'Equity:Opening:USD', kind: 'equity', owner: null, currency: 'USD' },
  { code: 'FX:ARS', kind: 'fx', owner: null, currency: 'ARS' },
  { code: 'FX:USD', kind: 'fx', owner: null, currency: 'USD' },
  { code: 'P:BancoNacion:ARS', kind: 'asset', owner: 'P', currency: 'ARS' },
  { code: 'P:BancoNacion:USD:Shared', kind: 'asset', owner: 'P', currency: 'USD' },
  { code: 'P:Pension', kind: 'income', owner: null, currency: 'ARS' },
  { code: 'P:Pension:USD', kind: 'income', owner: null, currency: 'USD' },
  { code: 'P:BankInterest', kind: 'income', owner: null, currency: 'ARS' },
  { code: 'P:BankInterest:USD', kind: 'income', owner: null, currency: 'USD' },
  { code: 'P:Rent-Ezeiza2:USD', kind: 'income', owner: null, currency: 'USD' },
  { code: 'P:Rent-Ezeiza2', kind: 'income', owner: null, currency: 'ARS' },
  { code: 'P:Sierra:ARBA', kind: 'expense', owner: null, currency: 'ARS' },
  { code: 'P:Sierra:Coop-Electric', kind: 'expense', owner: null, currency: 'ARS' },
  { code: 'P:Sierra:Muni', kind: 'expense', owner: null, currency: 'ARS' },
  { code: 'P:Sierra:Water', kind: 'expense', owner: null, currency: 'ARS' },
  { code: 'C:ARBA:USD', kind: 'expense', owner: null, currency: 'USD' },
  { code: 'C:Ezeiza:Municipal:USD', kind: 'expense', owner: null, currency: 'USD' },
  { code: 'C:Personal:Other:USD', kind: 'expense', owner: null, currency: 'USD' },
  { code: 'C:Tax:Monotributo:USD', kind: 'expense', owner: null, currency: 'USD' },
  { code: 'P:Sierra:ARBA:USD', kind: 'expense', owner: null, currency: 'USD' },
  { code: 'P:Sierra:Coop-Electric:USD', kind: 'expense', owner: null, currency: 'USD' },
  { code: 'P:Sierra:Muni:USD', kind: 'expense', owner: null, currency: 'USD' },
  { code: 'P:Sierra:Water:USD', kind: 'expense', owner: null, currency: 'USD' },
  { code: 'Expense:Repairs', kind: 'expense', owner: null, currency: 'ARS' },
  { code: 'Expense:Repairs:USD', kind: 'expense', owner: null, currency: 'USD' },
  { code: 'Expense:Legal', kind: 'expense', owner: null, currency: 'ARS' },
  { code: 'Expense:Legal:USD', kind: 'expense', owner: null, currency: 'USD' },
  { code: 'Expense:Phone', kind: 'expense', owner: null, currency: 'ARS' },
  { code: 'Expense:Phone:USD', kind: 'expense', owner: null, currency: 'USD' },
  { code: 'Expense:Travel', kind: 'expense', owner: null, currency: 'ARS' },
  { code: 'Expense:Travel:USD', kind: 'expense', owner: null, currency: 'USD' },
  { code: 'Expense:Gifts', kind: 'expense', owner: null, currency: 'ARS' },
  { code: 'Expense:Gifts:USD', kind: 'expense', owner: null, currency: 'USD' },
  { code: 'Expense:Other', kind: 'expense', owner: null, currency: 'ARS' },
  { code: 'Expense:Other:USD', kind: 'expense', owner: null, currency: 'USD' },
  { code: 'Expense:BankFees', kind: 'expense', owner: null, currency: 'ARS' },
  { code: 'Expense:BankFees:USD', kind: 'expense', owner: null, currency: 'USD' },
]

async function accountId(code: string): Promise<string> {
  const row = await env.DB.prepare('SELECT id FROM account WHERE code = ?')
    .bind(code)
    .first<{ id: string }>()
  if (!row) throw new Error(`Missing seeded account ${code}`)
  return row.id
}

async function insertTransaction(
  options: {
    kind?: 'expense' | 'income' | 'transfer' | 'fx' | 'settlement' | 'reversal' | 'opening'
    reversesId?: string
    importEventId?: string
    finalized?: boolean
  } = {},
): Promise<string> {
  const id = crypto.randomUUID()
  await env.DB.prepare(
    `INSERT INTO txn (id, date, kind, description, reverses_id, import_event_id, finalized, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      testDate,
      options.kind ?? 'expense',
      'Migration test transaction',
      options.reversesId ?? null,
      options.importEventId ?? null,
      options.finalized ? 1 : 0,
      testActor,
      testInstant,
    )
    .run()
  return id
}

async function insertPosting(
  txnId: string,
  code: string,
  amountMinor: number,
  currency: 'ARS' | 'USD' | 'EUR' = 'ARS',
): Promise<void> {
  await env.DB.prepare(
    'INSERT INTO posting (txn_id, account_id, amount_minor, currency) VALUES (?, ?, ?, ?)',
  )
    .bind(txnId, await accountId(code), amountMinor, currency)
    .run()
}

async function insertAllocation(
  txnId: string,
  currency: 'ARS' | 'USD' | 'EUR',
  person: 'C' | 'D',
  shareMinor: number,
): Promise<void> {
  await env.DB.prepare(
    'INSERT INTO allocation (txn_id, currency, person, share_minor) VALUES (?, ?, ?, ?)',
  )
    .bind(txnId, currency, person, shareMinor)
    .run()
}

async function finalize(txnId: string): Promise<void> {
  await env.DB.prepare('UPDATE txn SET finalized = 1 WHERE id = ?').bind(txnId).run()
}

async function insertSharedExpense(): Promise<string> {
  const txnId = await insertTransaction()
  await insertPosting(txnId, 'P:Sierra:ARBA', 100)
  await insertPosting(txnId, 'C:Galicia:ARS', -100)
  await insertAllocation(txnId, 'ARS', 'C', 50)
  await insertAllocation(txnId, 'ARS', 'D', 50)
  await finalize(txnId)
  return txnId
}

// SQLite's default order is by bytes, the same as comparing the strings.
expectedAccounts.sort((a, b) => (a.code < b.code ? -1 : 1))

describe('ledger migration chart of accounts', () => {
  it('seeds the approved account codes, owners, kinds, and currencies', async () => {
    const result = await env.DB.prepare(
      'SELECT code, kind, owner, currency FROM account ORDER BY code',
    ).all<AccountSeed>()

    expect(result.results).toEqual(expectedAccounts)
  })

  it('rejects an asset owner outside C, D, and P', async () => {
    await expect(
      env.DB.prepare(
        `INSERT INTO account (id, code, kind, owner, currency, archived)
         VALUES (?, ?, 'asset', 'X', 'ARS', 0)`,
      )
        .bind(crypto.randomUUID(), 'test:invalid-owner')
        .run(),
    ).rejects.toThrow()
  })
})

describe('txn finalization trigger', () => {
  it('finalizes a balanced transaction with matching allocation shares', async () => {
    const txnId = await insertSharedExpense()
    const row = await env.DB.prepare('SELECT finalized FROM txn WHERE id = ?')
      .bind(txnId)
      .first<{ finalized: number }>()

    expect(row?.finalized).toBe(1)
  })

  it('rejects an empty transaction', async () => {
    const txnId = await insertTransaction()

    await expect(finalize(txnId)).rejects.toThrow()
  })

  it('requires transactions to be inserted as drafts', async () => {
    await expect(insertTransaction({ finalized: true })).rejects.toThrow()
  })

  it('checks that postings balance separately for each currency', async () => {
    const txnId = await insertTransaction({ kind: 'fx' })
    await insertPosting(txnId, 'P:Sierra:ARBA', 100)
    await insertPosting(txnId, 'C:Galicia:ARS', -90)
    await insertPosting(txnId, 'FX:USD', 100, 'USD')
    await insertPosting(txnId, 'C:Unreconciled:USD', -110, 'USD')
    await insertAllocation(txnId, 'ARS', 'C', 50)
    await insertAllocation(txnId, 'ARS', 'D', 50)
    await insertAllocation(txnId, 'USD', 'C', 100)
    await insertAllocation(txnId, 'USD', 'D', 0)

    await expect(finalize(txnId)).rejects.toThrow()
  })

  it('rejects allocation shares that do not match non-asset postings', async () => {
    const txnId = await insertTransaction()
    await insertPosting(txnId, 'P:Sierra:ARBA', 100)
    await insertPosting(txnId, 'C:Galicia:ARS', -100)
    await insertAllocation(txnId, 'ARS', 'C', 40)
    await insertAllocation(txnId, 'ARS', 'D', 50)

    await expect(finalize(txnId)).rejects.toThrow()
  })

  it('rejects a posting whose currency differs from its account', async () => {
    const txnId = await insertTransaction()
    await insertPosting(txnId, 'P:Sierra:ARBA', 100)
    await insertPosting(txnId, 'C:Galicia:USD', -100, 'ARS')
    await insertAllocation(txnId, 'ARS', 'C', 50)
    await insertAllocation(txnId, 'ARS', 'D', 50)

    await expect(finalize(txnId)).rejects.toThrow()
  })

  it('allows only the draft-to-finalized transaction update', async () => {
    const draftId = await insertTransaction()

    await expect(
      env.DB.prepare('UPDATE txn SET description = ? WHERE id = ?').bind('changed', draftId).run(),
    ).rejects.toThrow()

    const finalizedId = await insertSharedExpense()
    await expect(
      env.DB.prepare('UPDATE txn SET description = ? WHERE id = ?')
        .bind('changed', finalizedId)
        .run(),
    ).rejects.toThrow()
  })
})

describe('ledger append-only triggers', () => {
  it('blocks posting and allocation inserts, updates, and deletes after finalization', async () => {
    const txnId = await insertSharedExpense()
    const cAccountId = await accountId('C:Galicia:ARS')

    await expect(insertPosting(txnId, 'C:Galicia:ARS', -1)).rejects.toThrow()
    await expect(
      env.DB.prepare('UPDATE posting SET amount_minor = 49 WHERE txn_id = ? AND account_id = ?')
        .bind(txnId, cAccountId)
        .run(),
    ).rejects.toThrow()
    await expect(
      env.DB.prepare('DELETE FROM posting WHERE txn_id = ? AND account_id = ?')
        .bind(txnId, cAccountId)
        .run(),
    ).rejects.toThrow()
    await expect(insertAllocation(txnId, 'ARS', 'C', 0)).rejects.toThrow()
    await expect(
      env.DB.prepare(
        "UPDATE allocation SET share_minor = 49 WHERE txn_id = ? AND currency = 'ARS' AND person = 'C'",
      )
        .bind(txnId)
        .run(),
    ).rejects.toThrow()
    await expect(
      env.DB.prepare(
        "DELETE FROM allocation WHERE txn_id = ? AND currency = 'ARS' AND person = 'C'",
      )
        .bind(txnId)
        .run(),
    ).rejects.toThrow()
  })

  it('blocks transaction deletion', async () => {
    const txnId = await insertSharedExpense()

    await expect(env.DB.prepare('DELETE FROM txn WHERE id = ?').bind(txnId).run()).rejects.toThrow()
  })

  it('allows each finalized transaction to be reversed at most once', async () => {
    const originalId = await insertSharedExpense()
    await insertTransaction({ kind: 'reversal', reversesId: originalId })

    await expect(insertTransaction({ kind: 'reversal', reversesId: originalId })).rejects.toThrow()
  })

  it('allows each imported event to be recorded at most once', async () => {
    await insertTransaction({ importEventId: 'import-event-test' })

    await expect(insertTransaction({ importEventId: 'import-event-test' })).rejects.toThrow()
  })

  it('prevents account owner, kind, and currency changes after postings exist', async () => {
    const txnId = await insertTransaction()
    await insertPosting(txnId, 'P:BancoNacion:ARS', -100)

    const account = await accountId('P:BancoNacion:ARS')
    await expect(
      env.DB.prepare('UPDATE account SET owner = ? WHERE id = ?').bind('C', account).run(),
    ).rejects.toThrow()
    await expect(
      env.DB.prepare('UPDATE account SET currency = ? WHERE id = ?').bind('USD', account).run(),
    ).rejects.toThrow()
    await expect(
      env.DB.prepare('UPDATE account SET kind = ?, owner = NULL WHERE id = ?')
        .bind('expense', account)
        .run(),
    ).rejects.toThrow()
  })
})
