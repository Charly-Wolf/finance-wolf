import { env } from 'cloudflare:workers'
import { afterEach, describe, expect, it } from 'vitest'

const cutoff = '2026-06-30'

type Draft = {
  id?: string
  date?: string
  kind?: 'expense' | 'opening' | 'reversal'
  reversesId?: string
  importEventId?: string
}

/** A balanced transaction between a pool account and opening equity, finalized in one batch. */
function writeStatements({
  id = crypto.randomUUID(),
  date = cutoff,
  kind = 'expense',
  reversesId,
  importEventId,
}: Draft): D1PreparedStatement[] {
  const posting = (code: string, amountMinor: number) =>
    env.DB.prepare(
      `INSERT INTO posting (txn_id, account_id, amount_minor, currency)
       SELECT ?, id, ?, 'ARS' FROM account WHERE code = ?`,
    ).bind(id, amountMinor, code)
  const share = (person: 'C' | 'D') =>
    env.DB.prepare(
      "INSERT INTO allocation (txn_id, currency, person, share_minor) VALUES (?, 'ARS', ?, -50)",
    ).bind(id, person)

  return [
    env.DB.prepare(
      `INSERT INTO txn (id, date, kind, description, reverses_id, import_event_id, finalized,
                        created_by, created_at)
       VALUES (?, ?, ?, 'Opening rule test', ?, ?, 0, 'carlos@example.test',
               '2026-12-28T12:00:00.000Z')`,
    ).bind(id, date, kind, reversesId ?? null, importEventId ?? null),
    posting('P:BancoNacion:ARS', 100),
    posting('Equity:Opening:ARS', -100),
    share('C'),
    share('D'),
    env.DB.prepare('UPDATE txn SET finalized = 1 WHERE id = ?').bind(id),
  ]
}

async function write(draft: Draft = {}): Promise<string> {
  const id = draft.id ?? crypto.randomUUID()
  await env.DB.batch(writeStatements({ ...draft, id }))
  return id
}

const reverse = (originalId: string, date = cutoff) =>
  write({ kind: 'reversal', reversesId: originalId, date })

async function exists(id: string): Promise<boolean> {
  return (await env.DB.prepare('SELECT id FROM txn WHERE id = ?').bind(id).first()) !== null
}

// The ledger is append-only, so each test voids what it left live.
afterEach(async () => {
  const live = await env.DB.prepare(
    `SELECT id FROM txn t WHERE kind <> 'reversal' AND finalized = 1
       AND NOT EXISTS (SELECT 1 FROM txn r WHERE r.reverses_id = t.id)`,
  ).all<{ id: string }>()
  for (const { id } of live.results) await reverse(id)
})

describe('opening migration', () => {
  it('seeds one opening equity account per currency', async () => {
    const result = await env.DB.prepare(
      "SELECT code, currency, owner FROM account WHERE kind = 'equity' ORDER BY code",
    ).all()

    expect(result.results).toEqual(
      ['ARS', 'EUR', 'USD'].map((currency) => ({
        code: `Equity:Opening:${currency}`,
        currency,
        owner: null,
      })),
    )
  })
})

describe('opening triggers', () => {
  it('refuses a second live opening', async () => {
    await write({ kind: 'opening' })

    await expect(write({ kind: 'opening', date: '2026-07-31' })).rejects.toThrow(
      'an opening is already live',
    )
  })

  it('allows a new opening once the previous one is voided', async () => {
    await reverse(await write({ kind: 'opening' }))

    await expect(write({ kind: 'opening' })).resolves.toEqual(expect.any(String))
  })

  it.each(['2026-06-29', cutoff])('refuses an opening over a live entry dated %s', async (date) => {
    await write({ date })

    await expect(write({ kind: 'opening' })).rejects.toThrow(
      'entries exist on or before the opening date',
    )
  })

  it('ignores voided and later entries when opening', async () => {
    await reverse(await write({ date: '2026-06-01' }), '2026-06-01')
    await write({ date: '2026-07-01' })

    await expect(write({ kind: 'opening' })).resolves.toEqual(expect.any(String))
  })

  it('lets an imported adjustment sit on top of imported history', async () => {
    await write({ date: '2026-06-01', importEventId: 'history-row' })

    await expect(write({ kind: 'opening', importEventId: 'opening-adjustment' })).resolves.toEqual(
      expect.any(String),
    )
  })

  it.each(['2026-06-01', cutoff])('refuses a new entry dated %s under an opening', async (date) => {
    await write({ kind: 'opening' })

    await expect(write({ date })).rejects.toThrow('date is on or before the opening cutoff')
  })

  it('allows later entries and voids under an opening', async () => {
    const opening = await write({ kind: 'opening' })
    const later = await write({ date: '2026-07-01' })

    await expect(reverse(later, '2026-07-01')).resolves.toEqual(expect.any(String))
    await expect(reverse(opening)).resolves.toEqual(expect.any(String))
  })

  it('accepts earlier entries again once the opening is voided', async () => {
    await reverse(await write({ kind: 'opening' }))

    await expect(write({ date: '2026-06-01' })).resolves.toEqual(expect.any(String))
  })

  it('rolls back the whole batch when a rule fails', async () => {
    await write({ kind: 'opening' })
    const id = crypto.randomUUID()

    await expect(write({ id })).rejects.toThrow()
    expect(await exists(id)).toBe(false)
  })
})
