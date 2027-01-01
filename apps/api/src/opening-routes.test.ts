import { env } from 'cloudflare:workers'
import { buildOpening, type BalancesResponse, type Currency } from '@finance-wolf/shared'
import { afterEach, describe, expect, it } from 'vitest'
import { app } from './app'
import { readLiveOpeningId } from './opening'
import { loadLedgerAccounts } from './transactions'

const actorEmail = 'carlos@example.test'
const testBindings = {
  ...env,
  ENVIRONMENT: 'development',
  DEV_AUTH_EMAIL: actorEmail,
  MEMBERS: JSON.stringify({ [actorEmail]: 'C' }),
}
const cutoff = '2026-06-30'

async function accountId(code: string): Promise<string> {
  const row = await env.DB.prepare('SELECT id FROM account WHERE code = ?')
    .bind(code)
    .first<{ id: string }>()
  if (!row) throw new Error(`Missing seeded account ${code}`)
  return row.id
}

const post = (path: string, body: unknown) =>
  app.request(
    path,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    testBindings,
  )

async function openingBody(date = cutoff) {
  const opening = buildOpening(
    {
      balances: [
        { accountId: await accountId('C:Galicia:ARS'), amountMinor: 1_000 },
        { accountId: await accountId('P:BancoNacion:ARS'), amountMinor: 501 },
      ],
      iou: { ARS: 300, USD: -20 },
      equityAccountIds: {
        ARS: await accountId('Equity:Opening:ARS'),
        USD: await accountId('Equity:Opening:USD'),
      },
    },
    await loadLedgerAccounts(env.DB),
  )
  return {
    id: crypto.randomUUID(),
    date,
    kind: 'opening',
    description: 'Opening balances',
    ...opening,
  }
}

async function expenseBody(date: string) {
  return {
    id: crypto.randomUUID(),
    date,
    description: 'Groceries',
    preset: 'shared',
    amountMinor: 100,
    currency: 'ARS',
    fundingAccountId: await accountId('C:Galicia:ARS'),
    categoryAccountId: await accountId('P:Sierra:ARBA'),
  }
}

async function errorCode(response: Response): Promise<[number, string]> {
  const body = (await response.json()) as { error: { code: string } }
  return [response.status, body.error.code]
}

const voidEntry = (id: string, date = cutoff) =>
  post(`/api/transactions/${id}/reverse`, { id: crypto.randomUUID(), date })

async function created<T extends { id: string }>(body: T): Promise<T> {
  expect((await post('/api/transactions', body)).status).toBe(201)
  return body
}

async function balances(): Promise<BalancesResponse> {
  const response = await app.request('/api/balances', {}, testBindings)
  return (await response.json()) as BalancesResponse
}

const minorOf = (rows: { currency: Currency; minor: number }[], currency: Currency) =>
  rows.find((row) => row.currency === currency)?.minor

// The ledger is append-only, so each test voids what it left live.
afterEach(async () => {
  const live = await env.DB.prepare(
    `SELECT id, date FROM txn t WHERE kind <> 'reversal' AND finalized = 1
       AND NOT EXISTS (SELECT 1 FROM txn r WHERE r.reverses_id = t.id)`,
  ).all<{ id: string; date: string }>()
  for (const { id, date } of live.results) await voidEntry(id, date)
})

describe('opening balances through the API', () => {
  it('is corrected in one request, after which forgotten entries are included', async () => {
    const opening = await created(await openingBody())
    const forgotten = await created({
      ...(await expenseBody('2026-06-15')),
      beforeOpening: 'forgotten',
      openingId: opening.id,
    })
    const before = await balances()

    const correction = await openingBody()
    const galicia = await accountId('C:Galicia:ARS')
    const equity = await accountId('Equity:Opening:ARS')
    correction.postings = correction.postings.map((posting) => {
      if (posting.accountId === galicia) return { ...posting, amountMinor: 900 }
      return posting.accountId === equity ? { ...posting, amountMinor: -1_401 } : posting
    })
    // 350 is the debt with the forgotten bill; the shares follow from it.
    correction.allocations = correction.allocations.map((allocation) => {
      if (allocation.currency !== 'ARS') return allocation
      return { ...allocation, shareMinor: allocation.person === 'C' ? -1_501 : 100 }
    })
    const response = await post(`/api/transactions/${opening.id}/replace`, {
      reversalId: crypto.randomUUID(),
      transaction: correction,
    })

    expect(response.status).toBe(201)
    const after = await balances()
    expect(after.accounts).toEqual(before.accounts)
    expect(after.iou).toEqual(before.iou)
    const listed = await app.request('/api/transactions', {}, testBindings)
    const entries = (await listed.json()) as { id: string; beforeOpening: string | null }[]
    expect(entries.find(({ id }) => id === forgotten.id)?.beforeOpening).toBe('included')
  })

  it('is replaced only by an opening, and an opening replaces only an opening', async () => {
    const opening = await created(await openingBody())
    const expense = await created(await expenseBody('2026-07-01'))
    const replace = async (id: string, transaction: unknown) =>
      errorCode(
        await post(`/api/transactions/${id}/replace`, {
          reversalId: crypto.randomUUID(),
          transaction,
        }),
      )

    expect(await replace(opening.id, await expenseBody('2026-07-02'))).toEqual([409, 'conflict'])
    expect(await replace(expense.id, await openingBody())).toEqual([409, 'conflict'])
  })

  it('keeps the old opening when the correction is refused', async () => {
    const opening = await created(await openingBody())
    await created({ ...(await expenseBody('2026-06-15')), beforeOpening: 'included' })

    const response = await post(`/api/transactions/${opening.id}/replace`, {
      reversalId: crypto.randomUUID(),
      transaction: await openingBody('2026-06-01'),
    })

    expect(await errorCode(response)).toEqual([409, 'marked_after_cutoff'])
    expect(await readLiveOpeningId(env.DB)).toBe(opening.id)
  })

  it('drops the provisional flag while an opening is live', async () => {
    expect((await balances()).provisional).toBe(true)

    const opening = await created(await openingBody())
    expect((await balances()).provisional).toBe(false)

    expect((await voidEntry(opening.id)).status).toBe(201)
    expect((await balances()).provisional).toBe(true)
  })

  it('sets account balances, pool and IOU', async () => {
    await created(await openingBody())

    const result = await balances()
    expect(minorOf(result.iou, 'ARS')).toBe(300)
    expect(minorOf(result.iou, 'USD')).toBe(-20)
    expect(minorOf(result.pool, 'ARS')).toBe(501)
    expect(result.accounts.find(({ code }) => code === 'C:Galicia:ARS')?.minor).toBe(1_000)
  })

  it('replays the same opening and conflicts on a changed payload', async () => {
    const body = await created(await openingBody())

    expect((await post('/api/transactions', body)).status).toBe(200)
    expect(
      await errorCode(await post('/api/transactions', { ...body, description: 'Changed' })),
    ).toEqual([409, 'conflict'])
  })

  it('refuses a second opening and accepts it after a void', async () => {
    const first = await created(await openingBody())

    expect(await errorCode(await post('/api/transactions', await openingBody()))).toEqual([
      409,
      'opening_exists',
    ])
    expect((await voidEntry(first.id)).status).toBe(201)
    await created(await openingBody())
    expect(minorOf((await balances()).iou, 'ARS')).toBe(300)
  })

  it('refuses an opening over earlier entries', async () => {
    await created(await expenseBody(cutoff))
    const body = await openingBody()

    expect(await errorCode(await post('/api/transactions', body))).toEqual([
      409,
      'entries_before_cutoff',
    ])
  })

  it('refuses a new or corrected entry on or before the cutoff', async () => {
    await created(await openingBody())

    expect(await errorCode(await post('/api/transactions', await expenseBody(cutoff)))).toEqual([
      409,
      'before_cutoff',
    ])

    const later = await created(await expenseBody('2026-07-01'))
    const reversalId = crypto.randomUUID()
    const replaced = await post(`/api/transactions/${later.id}/replace`, {
      reversalId,
      transaction: await expenseBody(cutoff),
    })
    expect(await errorCode(replaced)).toEqual([409, 'before_cutoff'])
    expect(
      await env.DB.prepare('SELECT id FROM txn WHERE id = ?').bind(reversalId).first(),
    ).toBeNull()
  })

  it('refuses an income on or before the cutoff', async () => {
    await created(await openingBody())

    const response = await post('/api/transactions', {
      id: crypto.randomUUID(),
      date: cutoff,
      description: 'Rent',
      preset: 'shared-income',
      amountMinor: 100,
      currency: 'ARS',
      receivingAccountId: await accountId('P:BancoNacion:ARS'),
      incomeAccountId: await accountId('P:Pension'),
    })

    expect(await errorCode(response)).toEqual([409, 'before_cutoff'])
  })

  it('refuses a bill payment dated on or before the cutoff', async () => {
    const propertyId = crypto.randomUUID()
    const billerId = crypto.randomUUID()
    const templateId = crypto.randomUUID()
    const instanceId = crypto.randomUUID()
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO property (id, code, name, owner, identifiers)
         VALUES (?, 'opening-property', 'Property', 'P', '{}')`,
      ).bind(propertyId),
      env.DB.prepare(
        "INSERT INTO biller (id, code, name) VALUES (?, 'opening-biller', 'Biller')",
      ).bind(billerId),
      env.DB.prepare(
        `INSERT INTO obligation_template
          (id, property_id, biller_id, kind, label, schedule, allocation_rule,
           expense_account_id, currency)
         VALUES (?, ?, ?, 'payment', 'Water', '{"type":"monthly","dueDay":21}', 'shared', ?, 'ARS')`,
      ).bind(templateId, propertyId, billerId, await accountId('P:Sierra:Water')),
      env.DB.prepare(
        `INSERT INTO obligation_instance (id, template_id, period, due_date, responsible)
         VALUES (?, ?, '2026-06', '2026-06-21', 'C')`,
      ).bind(instanceId, templateId),
    ])
    await created(await openingBody())

    const response = await post(`/api/obligations/${instanceId}/pay`, {
      id: crypto.randomUUID(),
      date: cutoff,
      fundingAccountId: await accountId('C:Galicia:ARS'),
      amounts: [{ kind: 'principal', amountMinor: 100 }],
      allocations: [
        { person: 'C', shareMinor: 50 },
        { person: 'D', shareMinor: 50 },
      ],
    })

    expect(await errorCode(response)).toEqual([409, 'before_cutoff'])
  })
})

describe('entries dated on or before the opening', () => {
  type Answer = 'included' | 'forgotten'
  const liveOpeningId = async () => (await readLiveOpeningId(env.DB)) ?? crypto.randomUUID()
  const answer = async (beforeOpening: Answer) =>
    beforeOpening === 'forgotten'
      ? { beforeOpening, openingId: await liveOpeningId() }
      : { beforeOpening }
  const old = async (beforeOpening: Answer) => ({
    ...(await expenseBody('2026-06-10')),
    amountMinor: 101,
    ...(await answer(beforeOpening)),
  })
  const figures = async () => {
    const { accounts, iou, pool, people } = await balances()
    return { accounts, iou, pool, people }
  }
  const galicia = async () =>
    (await balances()).accounts.find(({ code }) => code === 'C:Galicia:ARS')?.minor
  const listed = async (id: string) => {
    const response = await app.request('/api/transactions', {}, testBindings)
    const items = (await response.json()) as { id: string; beforeOpening: Answer | null }[]
    return items.find((item) => item.id === id)
  }

  it('lists an included entry without changing any figure, nor when voided', async () => {
    await created(await openingBody())
    const before = await figures()

    const body = await created(await old('included'))
    expect(await figures()).toEqual(before)
    expect(await listed(body.id)).toMatchObject({ date: '2026-06-10', beforeOpening: 'included' })

    expect((await voidEntry(body.id, body.date)).status).toBe(201)
    expect(await figures()).toEqual(before)
  })

  it('applies a forgotten entry, odd centavo included, and restores all when voided', async () => {
    await created(await openingBody())
    const before = await figures()

    const body = await created(await old('forgotten'))
    expect(await galicia()).toBe(1_000 - 101)
    // Carlos paid 101 and bears 51.
    expect(minorOf((await balances()).iou, 'ARS')).toBe(300 + 50)
    expect(await listed(body.id)).toMatchObject({ beforeOpening: 'forgotten' })

    expect((await voidEntry(body.id, body.date)).status).toBe(201)
    expect(await figures()).toEqual(before)
  })

  it.each([
    ['included', 0],
    ['forgotten', 7],
  ] as const)('handles a dollar purchase answered as %s', async (beforeOpening, usdMinor) => {
    await created(await openingBody())
    const before = await balances()

    const body = await created({
      id: crypto.randomUUID(),
      date: cutoff,
      description: 'Dollars',
      preset: 'usd-half',
      arsMinor: 101,
      usdMinor: 7,
      poolArsAccountId: await accountId('P:BancoNacion:ARS'),
      carlosUsdAccountId: await accountId('C:BancoNacion:USD:Carlos'),
      danielaUsdAccountId: await accountId('D:BancoNacion:USD:Daniela'),
      fxArsAccountId: await accountId('FX:ARS'),
      fxUsdAccountId: await accountId('FX:USD'),
      fxRate: '14.4286',
      fxSource: 'bank',
      ...(await answer(beforeOpening)),
    })

    const after = await balances()
    const dollars = after.accounts
      .filter(({ code }) => code.includes('BancoNacion:USD:'))
      .reduce((sum, { minor }) => sum + (minor ?? 0), 0)
    expect(dollars).toBe(usdMinor)
    expect(minorOf(after.pool, 'ARS')).toBe(usdMinor ? 400 : 501)
    expect(after.iou).toEqual(before.iou)
    expect((await voidEntry(body.id, body.date)).status).toBe(201)
    expect((await balances()).accounts).toEqual(before.accounts)
  })

  it.each([
    ['included', 0],
    ['forgotten', 100],
  ] as const)('handles a settlement answered as %s', async (beforeOpening, paid) => {
    await created(await openingBody())
    const before = { iou: minorOf((await balances()).iou, 'ARS'), galicia: await galicia() }

    await created({
      id: crypto.randomUUID(),
      date: cutoff,
      description: 'Settlement',
      preset: 'settlement',
      amountMinor: 100,
      currency: 'ARS',
      fromAccountId: await accountId('D:Unreconciled:ARS'),
      toAccountId: await accountId('C:Galicia:ARS'),
      ...(await answer(beforeOpening)),
    })

    expect(minorOf((await balances()).iou, 'ARS')).toBe(before.iou! - paid)
    expect(await galicia()).toBe(before.galicia! + paid)
  })

  it('replays the same answer and conflicts on the other one', async () => {
    await created(await openingBody())
    const body = await created(await old('forgotten'))

    expect((await post('/api/transactions', body)).status).toBe(200)
    expect(
      await errorCode(await post('/api/transactions', { ...(await old('included')), id: body.id })),
    ).toEqual([409, 'conflict'])
  })

  it('refuses an answer for a later date or without an opening', async () => {
    expect(await errorCode(await post('/api/transactions', await old('forgotten')))).toEqual([
      409,
      'not_before_cutoff',
    ])
    await created(await openingBody())
    const late = { ...(await old('included')), date: '2026-07-01' }
    expect(await errorCode(await post('/api/transactions', late))).toEqual([
      409,
      'not_before_cutoff',
    ])
  })

  it('counts a forgotten entry as included once the opening is corrected', async () => {
    const opening = await created(await openingBody())
    const body = await created(await old('forgotten'))
    expect(await galicia()).toBe(899)

    expect((await voidEntry(opening.id)).status).toBe(201)
    await created(await openingBody())

    expect(await galicia()).toBe(1_000)
    expect(minorOf((await balances()).iou, 'ARS')).toBe(300)
    expect(await listed(body.id)).toMatchObject({ beforeOpening: 'included' })
    // Voiding it afterwards leaves the corrected opening alone.
    expect((await voidEntry(body.id, body.date)).status).toBe(201)
    expect(await galicia()).toBe(1_000)
  })

  it('refuses a forgotten entry answered about an opening that was corrected since', async () => {
    const opening = await created(await openingBody())
    const stale = await old('forgotten')
    const later = await created(await expenseBody('2026-07-01'))
    await voidEntry(opening.id)
    await created(await openingBody())
    const before = await figures()

    expect(await errorCode(await post('/api/transactions', stale))).toEqual([
      409,
      'not_before_cutoff',
    ])
    const edited = await post(`/api/transactions/${later.id}/replace`, {
      reversalId: crypto.randomUUID(),
      transaction: stale,
    })
    expect(await errorCode(edited)).toEqual([409, 'not_before_cutoff'])
    expect(await figures()).toEqual(before)
  })

  it('refuses to correct the opening to a date that leaves a marked entry out', async () => {
    const opening = await created(await openingBody())
    await created(await old('included'))
    await voidEntry(opening.id)

    expect(
      await errorCode(await post('/api/transactions', await openingBody('2026-06-09'))),
    ).toEqual([409, 'marked_after_cutoff'])
  })

  it.each(['included', 'forgotten'] as const)(
    'refuses to edit an %s entry while no opening is live, and still voids it',
    async (answered) => {
      const opening = await created(await openingBody())
      const marked = await created(await old(answered))
      await voidEntry(opening.id)

      for (const date of ['2026-06-10', '2026-07-01']) {
        const edited = await post(`/api/transactions/${marked.id}/replace`, {
          reversalId: crypto.randomUUID(),
          transaction: await expenseBody(date),
        })
        expect(await errorCode(edited)).toEqual([409, 'opening_missing'])
      }
      expect((await voidEntry(marked.id, '2026-06-10')).status).toBe(201)
    },
  )

  it('moves an entry across the opening date, and back', async () => {
    await created(await openingBody())
    const edit = (id: string, transaction: object) =>
      post(`/api/transactions/${id}/replace`, { reversalId: crypto.randomUUID(), transaction })
    const later = await created({ ...(await expenseBody('2026-07-01')), amountMinor: 101 })
    expect(await galicia()).toBe(899)

    const included = await old('included')
    expect((await edit(later.id, included)).status).toBe(201)
    expect(await galicia()).toBe(1_000)

    const forgotten = await old('forgotten')
    expect((await edit(included.id, forgotten)).status).toBe(201)
    expect(await galicia()).toBe(899)

    const back = { ...(await expenseBody('2026-07-01')), amountMinor: 101 }
    expect((await edit(forgotten.id, back)).status).toBe(201)
    expect(await galicia()).toBe(899)
    expect(await listed(back.id)).toMatchObject({ beforeOpening: null })
  })

  it('moves a dollar purchase across the opening date', async () => {
    const opening = await created(await openingBody())
    const atOpening = await figures()
    const purchase = async (date: string, mark: object = {}) => ({
      id: crypto.randomUUID(),
      date,
      description: 'USD purchase',
      preset: 'usd-carlos',
      arsMinor: 101,
      usdMinor: 11,
      poolArsAccountId: await accountId('P:BancoNacion:ARS'),
      carlosUsdAccountId: await accountId('C:BancoNacion:USD:Carlos'),
      fxArsAccountId: await accountId('FX:ARS'),
      fxUsdAccountId: await accountId('FX:USD'),
      fxRate: '9.1818',
      fxSource: 'Banco Nación',
      ...mark,
    })
    const edit = (id: string, transaction: object) =>
      post(`/api/transactions/${id}/replace`, { reversalId: crypto.randomUUID(), transaction })
    const later = await created(await purchase('2026-07-01'))
    const counted = await figures()

    const unanswered = await edit(later.id, await purchase('2026-06-10'))
    expect(await errorCode(unanswered)).toEqual([409, 'before_cutoff'])
    expect(await figures()).toEqual(counted)

    const included = await purchase('2026-06-10', await answer('included'))
    expect((await edit(later.id, included)).status).toBe(201)
    expect(await figures()).toEqual(atOpening)

    const forgotten = await purchase('2026-06-10', await answer('forgotten'))
    expect((await edit(included.id, forgotten)).status).toBe(201)
    expect(await figures()).toEqual(counted)

    expect((await voidEntry(opening.id)).status).toBe(201)
    const withoutOpening = await edit(forgotten.id, await purchase('2026-07-01'))
    expect(await errorCode(withoutOpening)).toEqual([409, 'opening_missing'])
  })
})

describe('the live opening for the forms', () => {
  const read = (bindings = testBindings) => app.request('/api/opening', {}, bindings)

  it('gives only the ID and date of the live opening', async () => {
    expect(await (await read()).json()).toEqual({ opening: null })

    const opening = await created(await openingBody())
    expect(await (await read()).json()).toEqual({ opening: { id: opening.id, date: cutoff } })

    expect((await voidEntry(opening.id)).status).toBe(201)
    expect(await (await read()).json()).toEqual({ opening: null })
  })

  it('is refused without a session', async () => {
    expect((await read({ ...testBindings, ENVIRONMENT: 'production' })).status).toBe(401)
  })
})

describe('how long the debt has been there, and settling it from the pool', () => {
  const since = async () => (await balances()).iou.find(({ currency }) => currency === 'ARS')?.since
  const fromPool = async (amountMinor: number, date: string) => ({
    id: crypto.randomUUID(),
    date,
    description: 'Settlement',
    preset: 'settlement',
    amountMinor,
    currency: 'ARS',
    fromAccountId: await accountId('P:BancoNacion:ARS'),
    toAccountId: await accountId('C:Galicia:ARS'),
  })

  it('says null since the opening, then the day the debt came back', async () => {
    await created(await openingBody())
    expect(await since()).toBeNull()

    const paid = await created(await fromPool(600, '2026-07-02'))
    const settled = await balances()
    expect(minorOf(settled.iou, 'ARS')).toBe(0)
    expect(settled.iou.find(({ currency }) => currency === 'ARS')).not.toHaveProperty('since')

    await created(await expenseBody('2026-07-05'))
    expect(await since()).toBe('2026-07-05')

    expect((await voidEntry(paid.id, paid.date)).status).toBe(201)
    expect(await since()).toBeNull()
  })
})
