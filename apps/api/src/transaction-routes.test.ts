import { env } from 'cloudflare:workers'
import { describe, expect, it } from 'vitest'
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

async function rawTransaction(
  options: {
    date?: string
    assetCode?: string
    id?: string
  } = {},
) {
  return {
    id: options.id ?? crypto.randomUUID(),
    date: options.date ?? '2026-12-27',
    description: 'Shared property expense',
    preset: 'shared',
    amountMinor: 100,
    currency: 'ARS',
    fundingAccountId: await accountId(options.assetCode ?? 'C:Galicia:ARS'),
    categoryAccountId: await accountId('P:Sierra:ARBA'),
  }
}

async function createTransaction(body: unknown) {
  return app.request(
    '/api/transactions',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    testBindings,
  )
}

describe('GET /api/accounts', () => {
  it('returns the chart ordered by account code', async () => {
    const response = await app.request('/api/accounts', {}, testBindings)
    expect(response.status).toBe(200)
    const accounts = (await response.json()) as { code: string; archived: boolean }[]

    expect(accounts.map(({ code }) => code)).toEqual([...accounts.map(({ code }) => code)].sort())
    expect(accounts).toContainEqual(
      expect.objectContaining({ code: 'P:BancoNacion:ARS', archived: false }),
    )
  })
})

describe('POST /api/transactions', () => {
  it('creates a validated transaction and records its audit event', async () => {
    const body = await rawTransaction()
    const response = await createTransaction(body)
    expect(response.status).toBe(201)
    const result = (await response.json()) as { id: string; createdBy: string; finalized: boolean }

    expect(result).toMatchObject({
      id: body.id,
      createdBy: actorEmail,
      finalized: true,
    })

    const audit = await env.DB.prepare(
      'SELECT action, actor_email, entity_id FROM audit_log WHERE entity_id = ?',
    )
      .bind(body.id)
      .first()
    expect(audit).toEqual({
      action: 'transaction.created',
      actor_email: actorEmail,
      entity_id: body.id,
    })
    await expect(
      env.DB.prepare('UPDATE audit_log SET action = ? WHERE entity_id = ?')
        .bind('changed', body.id)
        .run(),
    ).rejects.toThrow()
    await expect(
      env.DB.prepare('DELETE FROM audit_log WHERE entity_id = ?').bind(body.id).run(),
    ).rejects.toThrow()
  })

  it('replays the same id and payload but conflicts on a changed payload', async () => {
    const body = await rawTransaction()

    expect((await createTransaction(body)).status).toBe(201)
    expect((await createTransaction(body)).status).toBe(200)
    expect((await createTransaction({ ...body, description: 'Changed description' })).status).toBe(
      409,
    )

    const count = await env.DB.prepare('SELECT COUNT(*) AS count FROM txn WHERE id = ?')
      .bind(body.id)
      .first<{ count: number }>()
    expect(count?.count).toBe(1)
  })

  it('builds and validates a preset transaction', async () => {
    const response = await createTransaction({
      id: crypto.randomUUID(),
      date: '2026-12-27',
      description: 'Shared property expense',
      preset: 'shared',
      amountMinor: 100,
      currency: 'ARS',
      fundingAccountId: await accountId('P:BancoNacion:ARS'),
      categoryAccountId: await accountId('P:Sierra:ARBA'),
    })

    expect(response.status).toBe(201)
    expect(await response.json()).toMatchObject({ kind: 'expense', finalized: true })
  })

  it('rejects invalid transaction dates', async () => {
    const body = await rawTransaction({ date: '2026-02-30' })
    const response = await createTransaction(body)

    expect(response.status).toBe(400)
    expect(await response.json()).toMatchObject({ error: { code: 'validation_error' } })
  })
})

describe('GET /api/transactions', () => {
  it('lists transactions when no filters are provided', async () => {
    const response = await app.request('/api/transactions', {}, testBindings)

    expect(response.status).toBe(200)
    expect(Array.isArray(await response.json())).toBe(true)
  })

  it('filters inclusively by date and by any posting to an account', async () => {
    const first = await rawTransaction({ date: '2026-12-27' })
    const second = await rawTransaction({
      date: '2026-12-28',
      assetCode: 'C:MercadoPago:ARS',
    })
    await createTransaction(first)
    await createTransaction(second)

    const account = await accountId('C:MercadoPago:ARS')
    const response = await app.request(
      `/api/transactions?from=2026-12-27&to=2026-12-28&account=${account}`,
      {},
      testBindings,
    )
    const transactions = (await response.json()) as { id: string }[]

    expect(response.status).toBe(200)
    expect(transactions.map(({ id }) => id)).toEqual([second.id])
  })
})

describe('GET /api/transactions reversedById', () => {
  it('names the reversal of a voided entry, even when it is dated in another month', async () => {
    const body = await rawTransaction({ date: '2025-03-10' })
    await createTransaction(body)
    const list = async () => {
      const response = await app.request(
        '/api/transactions?from=2025-03-01&to=2025-03-31',
        {},
        testBindings,
      )
      const items = (await response.json()) as { id: string; reversedById: string | null }[]
      return items.find(({ id }) => id === body.id)
    }
    expect(await list()).toMatchObject({ reversedById: null })

    const reversalId = crypto.randomUUID()
    const sister = 'daniela@example.test'
    const reversed = await app.request(
      `/api/transactions/${body.id}/reverse`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: reversalId, date: '2025-04-02' }),
      },
      {
        ...testBindings,
        DEV_AUTH_EMAIL: sister,
        MEMBERS: JSON.stringify({ [actorEmail]: 'C', [sister]: 'D' }),
      },
    )

    expect(reversed.status).toBe(201)
    expect(await reversed.json()).toMatchObject({ createdBy: sister, reversedById: null })
    expect(await list()).toMatchObject({ reversedById: reversalId })
  })
})

describe('POST /api/transactions/:id/reverse', () => {
  it('creates one dated reversal with negated postings and allocations and audits it', async () => {
    const original = await rawTransaction()
    await createTransaction(original)
    const reversalId = crypto.randomUUID()
    const response = await app.request(
      `/api/transactions/${original.id}/reverse`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: reversalId, date: '2026-12-28' }),
      },
      testBindings,
    )
    expect(response.status).toBe(201)
    const result = (await response.json()) as {
      id: string
      kind: string
      date: string
      reversesId: string
      postings: { amountMinor: number }[]
      allocations: { shareMinor: number }[]
    }

    expect(result).toMatchObject({
      id: reversalId,
      kind: 'reversal',
      date: '2026-12-28',
      reversesId: original.id,
    })
    expect(result.postings.map(({ amountMinor }) => amountMinor)).toEqual([-100, 100])
    expect(result.allocations.map(({ shareMinor }) => shareMinor)).toEqual([-50, -50])

    const replay = await app.request(
      `/api/transactions/${original.id}/reverse`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: reversalId, date: '2026-12-28' }),
      },
      testBindings,
    )
    expect(replay.status).toBe(200)

    const secondReversal = await app.request(
      `/api/transactions/${original.id}/reverse`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: crypto.randomUUID(), date: '2026-12-28' }),
      },
      testBindings,
    )
    expect(secondReversal.status).toBe(409)

    const audit = await env.DB.prepare(
      'SELECT action, actor_email, entity_id FROM audit_log WHERE entity_id = ?',
    )
      .bind(reversalId)
      .first()
    expect(audit).toEqual({
      action: 'transaction.reversed',
      actor_email: actorEmail,
      entity_id: reversalId,
    })
  })
})

const sisterEmail = 'daniela@example.test'
const sisterBindings = {
  ...testBindings,
  DEV_AUTH_EMAIL: sisterEmail,
  MEMBERS: JSON.stringify({ [actorEmail]: 'C', [sisterEmail]: 'D' }),
}

type ReplaceResult = {
  reversal: {
    id: string
    date: string
    kind: string
    reversesId: string
    fxRate: string | null
    fxSource: string | null
    createdBy: string
  }
  transaction: { id: string; date: string; reversesId: string | null; createdBy: string }
}

async function post(path: string, body: unknown, bindings = testBindings) {
  return app.request(
    path,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    bindings,
  )
}

async function sharedPreset(amountMinor: number, fundingCode: string, date = '2026-12-27') {
  return {
    id: crypto.randomUUID(),
    date,
    description: 'Shared property expense',
    preset: 'shared',
    amountMinor,
    currency: 'ARS',
    fundingAccountId: await accountId(fundingCode),
    categoryAccountId: await accountId('P:Sierra:ARBA'),
  }
}

async function createdOriginal() {
  const original = await rawTransaction()
  expect((await createTransaction(original)).status).toBe(201)
  return original
}

async function replacement(date = '2026-12-28') {
  return {
    reversalId: crypto.randomUUID(),
    transaction: await sharedPreset(75, 'C:Galicia:ARS', date),
  }
}

async function replace(originalId: string, body: unknown, bindings = testBindings) {
  return post(`/api/transactions/${originalId}/replace`, body, bindings)
}

async function rowCounts() {
  return env.DB.prepare(
    `SELECT (SELECT COUNT(*) FROM txn) AS txn,
            (SELECT COUNT(*) FROM posting) AS posting,
            (SELECT COUNT(*) FROM allocation) AS allocation,
            (SELECT COUNT(*) FROM audit_log) AS audit`,
  ).first()
}

async function arsTotals() {
  const response = await app.request('/api/balances', {}, testBindings)
  const balances = (await response.json()) as {
    iou: { currency: string; minor: number }[]
    pool: { currency: string; minor: number }[]
  }
  const ars = (items: { currency: string; minor: number }[]) =>
    items.find(({ currency }) => currency === 'ARS')?.minor ?? 0
  return { iou: ars(balances.iou), pool: ars(balances.pool) }
}

describe('POST /api/transactions/:id/replace', () => {
  it('leaves only the effect of the corrected entry on the pool and the IOU', async () => {
    const before = await arsTotals()
    const original = await sharedPreset(101, 'P:BancoNacion:ARS')
    expect((await createTransaction(original)).status).toBe(201)

    expect((await replace(original.id, await replacement())).status).toBe(201)

    const after = await arsTotals()
    expect(after.pool - before.pool).toBe(0)
    expect(after.iou - before.iou).toBe(37)
  })

  it('refuses a replacement on common dollars and leaves the original', async () => {
    const original = await createdOriginal()
    const before = await rowCounts()

    const response = await replace(original.id, {
      reversalId: crypto.randomUUID(),
      transaction: {
        ...(await sharedPreset(75, 'P:BancoNacion:USD:Shared')),
        currency: 'USD',
        categoryAccountId: await accountId('P:Sierra:Water:USD'),
      },
    })

    expect(response.status).toBe(400)
    expect(await response.text()).toContain('one person')
    expect(await rowCounts()).toEqual(before)
  })

  it('dates the reversal as the original and audits both entries', async () => {
    const original = await createdOriginal()
    const body = await replacement('2026-12-20')
    const response = await replace(original.id, body)

    expect(response.status).toBe(201)
    const result = (await response.json()) as ReplaceResult
    expect(result.reversal).toMatchObject({
      id: body.reversalId,
      date: original.date,
      kind: 'reversal',
      reversesId: original.id,
    })
    expect(result.transaction).toMatchObject({
      id: body.transaction.id,
      date: '2026-12-20',
      reversesId: null,
    })

    const audit = await env.DB.prepare(
      'SELECT action, entity_id, data FROM audit_log WHERE entity_id IN (?, ?) ORDER BY action',
    )
      .bind(body.reversalId, body.transaction.id)
      .all<{ action: string; entity_id: string; data: string }>()
    expect(audit.results.map((row) => ({ ...row, data: JSON.parse(row.data) as unknown }))).toEqual(
      [
        {
          action: 'transaction.created',
          entity_id: body.transaction.id,
          data: { date: '2026-12-20', kind: 'expense', replacesId: original.id },
        },
        {
          action: 'transaction.reversed',
          entity_id: body.reversalId,
          data: { originalId: original.id, date: original.date, replacedById: body.transaction.id },
        },
      ],
    )
  })

  it('keeps the FX rate and source of the original on the reversal', async () => {
    const original = {
      id: crypto.randomUUID(),
      date: '2026-12-27',
      description: 'USD purchase',
      preset: 'usd-carlos',
      arsMinor: 1000,
      usdMinor: 10,
      poolArsAccountId: await accountId('P:BancoNacion:ARS'),
      carlosUsdAccountId: await accountId('C:BancoNacion:USD:Carlos'),
      fxArsAccountId: await accountId('FX:ARS'),
      fxUsdAccountId: await accountId('FX:USD'),
      fxRate: '100',
      fxSource: 'bank',
    }
    expect((await createTransaction(original)).status).toBe(201)

    const response = await replace(original.id, await replacement())

    expect(response.status).toBe(201)
    const result = (await response.json()) as ReplaceResult
    expect(result.reversal).toMatchObject({ fxRate: '100', fxSource: 'bank' })
  })

  it('replays the same request without writing and conflicts on a changed one', async () => {
    const original = await createdOriginal()
    const body = await replacement()
    const first = await replace(original.id, body)
    const counts = await rowCounts()

    const replay = await replace(original.id, body)

    expect(replay.status).toBe(200)
    expect(await replay.json()).toEqual(await first.json())
    const changed = { ...body, transaction: { ...body.transaction, amountMinor: 80 } }
    expect((await replace(original.id, changed)).status).toBe(409)
    expect((await replace(original.id, await replacement())).status).toBe(409)
    expect(await rowCounts()).toEqual(counts)
  })

  it('conflicts on an already reversed original and on a reversal', async () => {
    const original = await createdOriginal()
    const reversalId = crypto.randomUUID()
    const reversed = await post(`/api/transactions/${original.id}/reverse`, {
      id: reversalId,
      date: '2026-12-28',
    })
    expect(reversed.status).toBe(201)

    expect((await replace(original.id, await replacement())).status).toBe(409)
    expect((await replace(reversalId, await replacement())).status).toBe(409)
  })

  it('conflicts on a used ID and writes nothing', async () => {
    const original = await createdOriginal()
    const other = await createdOriginal()
    const counts = await rowCounts()
    const body = await replacement()

    expect((await replace(original.id, { ...body, reversalId: other.id })).status).toBe(409)
    const usedEntryId = { ...body, transaction: { ...body.transaction, id: other.id } }
    expect((await replace(original.id, usedEntryId)).status).toBe(409)
    expect(await rowCounts()).toEqual(counts)
  })

  it('rolls back the reversal when the corrected entry fails inside the batch', async () => {
    const original = await createdOriginal()
    const body = await replacement()
    body.transaction.description = 'Forced failure'
    const counts = await rowCounts()
    await env.DB.prepare(
      `CREATE TRIGGER test_forced_failure BEFORE INSERT ON txn
       WHEN NEW.description = 'Forced failure'
       BEGIN SELECT RAISE(ABORT, 'forced failure'); END`,
    ).run()

    try {
      expect((await replace(original.id, body)).status).toBe(500)
    } finally {
      await env.DB.prepare('DROP TRIGGER test_forced_failure').run()
    }
    expect(await rowCounts()).toEqual(counts)
  })

  it('accepts only one of two simultaneous replacements', async () => {
    const original = await createdOriginal()
    const [first, second] = await Promise.all([
      replace(original.id, await replacement()),
      replace(original.id, await replacement()),
    ])

    expect([first.status, second.status].sort()).toEqual([201, 409])
  })

  it('lets the other member correct an entry, including a corrected one', async () => {
    const original = await createdOriginal()
    const body = await replacement()
    const response = await replace(original.id, body, sisterBindings)

    expect(response.status).toBe(201)
    const result = (await response.json()) as ReplaceResult
    expect(result.reversal.createdBy).toBe(sisterEmail)
    expect(result.transaction.createdBy).toBe(sisterEmail)
    expect((await replace(body.transaction.id, await replacement())).status).toBe(201)
  })

  it('rejects an unknown original and an archived account in the corrected entry', async () => {
    expect((await replace(crypto.randomUUID(), await replacement())).status).toBe(404)

    const original = await createdOriginal()
    const body = await replacement()
    const counts = await rowCounts()
    await env.DB.prepare('UPDATE account SET archived = 1 WHERE id = ?')
      .bind(body.transaction.fundingAccountId)
      .run()
    try {
      expect((await replace(original.id, body)).status).toBe(400)
    } finally {
      await env.DB.prepare('UPDATE account SET archived = 0 WHERE id = ?')
        .bind(body.transaction.fundingAccountId)
        .run()
    }
    expect(await rowCounts()).toEqual(counts)
  })
})

describe('shared income', () => {
  const income = async (receivingCode: string) => ({
    id: crypto.randomUUID(),
    date: '2026-12-27',
    description: 'Rent',
    preset: 'shared-income',
    amountMinor: 101,
    currency: 'ARS',
    receivingAccountId: await accountId(receivingCode),
    incomeAccountId: await accountId('P:Rent-Ezeiza2'),
  })

  it.each([
    ['P:BancoNacion:ARS', 101, 0],
    ['C:Galicia:ARS', 0, -50],
    ['D:Unreconciled:ARS', 0, 51],
  ])('records income into %s', async (code, pool, iou) => {
    const before = await arsTotals()
    const body = await income(code)
    const response = await createTransaction(body)

    expect(response.status).toBe(201)
    expect(await response.json()).toMatchObject({ kind: 'income', finalized: true })
    const after = await arsTotals()
    expect(after.pool - before.pool).toBe(pool)
    expect(after.iou - before.iou).toBe(iou)
  })

  it('replays the same income and conflicts on a changed one', async () => {
    const body = await income('P:BancoNacion:ARS')

    expect((await createTransaction(body)).status).toBe(201)
    expect((await createTransaction(body)).status).toBe(200)
    expect((await createTransaction({ ...body, amountMinor: 102 })).status).toBe(409)
  })

  it('corrects an income through replace', async () => {
    const before = await arsTotals()
    const original = await income('P:BancoNacion:ARS')
    expect((await createTransaction(original)).status).toBe(201)

    const response = await replace(original.id, {
      reversalId: crypto.randomUUID(),
      transaction: await income('C:Galicia:ARS'),
    })

    expect(response.status).toBe(201)
    const after = await arsTotals()
    expect(after.pool - before.pool).toBe(0)
    expect(after.iou - before.iou).toBe(-50)
  })
})

describe('USD purchases from the pool', () => {
  type Money = { currency: string; minor: number }

  async function snapshot(usdCode: string) {
    const response = await app.request('/api/balances', {}, testBindings)
    expect(response.status).toBe(200)
    const { iou, accounts } = (await response.json()) as {
      iou: Money[]
      accounts: (Money & { code: string })[]
    }
    const owed = (currency: string) => iou.find((item) => item.currency === currency)!.minor
    const held = (code: string) => accounts.find((item) => item.code === code)!.minor
    return [held('P:BancoNacion:ARS'), held(usdCode), owed('ARS'), owed('USD')]
  }

  const purchase = async (preset: string, fields: Record<string, string>) => ({
    id: crypto.randomUUID(),
    date: '2026-12-28',
    description: 'USD purchase',
    preset,
    arsMinor: 14_501,
    usdMinor: 11,
    poolArsAccountId: await accountId('P:BancoNacion:ARS'),
    ...Object.fromEntries(
      await Promise.all(
        Object.entries(fields).map(async ([field, code]) => [field, await accountId(code)]),
      ),
    ),
    fxArsAccountId: await accountId('FX:ARS'),
    fxUsdAccountId: await accountId('FX:USD'),
    fxRate: '1318.2727',
    fxSource: 'Banco Nación',
  })

  const carlosUsd = 'C:BancoNacion:USD:Carlos'
  const danielaUsd = 'D:BancoNacion:USD:Daniela'

  it.each([
    [
      'usd-half',
      { carlosUsdAccountId: carlosUsd, danielaUsdAccountId: danielaUsd },
      carlosUsd,
      6,
      0,
    ],
    ['usd-carlos', { carlosUsdAccountId: carlosUsd }, carlosUsd, 11, -7_250],
    ['usd-daniela', { danielaUsdAccountId: danielaUsd }, danielaUsd, 11, 7_251],
  ])('records and reverses %s', async (preset, fields, usdCode, bought, owedArs) => {
    const before = await snapshot(usdCode)
    const change = async () => (await snapshot(usdCode)).map((minor, i) => minor - before[i]!)
    const body = await purchase(preset, fields)

    const response = await createTransaction(body)
    expect(response.status).toBe(201)
    expect(await response.json()).toMatchObject({
      kind: 'fx',
      fxRate: '1318.2727',
      fxSource: 'Banco Nación',
      finalized: true,
    })
    expect(await change()).toEqual([-14_501, bought, owedArs, 0])

    expect((await createTransaction(body)).status).toBe(200)
    expect((await createTransaction({ ...body, usdMinor: 12 })).status).toBe(409)
    expect(await change()).toEqual([-14_501, bought, owedArs, 0])

    const reversal = await app.request(
      `/api/transactions/${body.id}/reverse`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: crypto.randomUUID(), date: body.date }),
      },
      testBindings,
    )
    expect(reversal.status).toBe(201)
    expect(await change()).toEqual([0, 0, 0, 0])
  })

  // 14501 used: half of 29002 leaves the debt alone.
  it.each([
    [29_002, 0],
    [35_000, 2_999],
  ])('records and voids a purchase out of %i withdrawn', async (withdrawnMinor, owedArs) => {
    const before = await snapshot(carlosUsd)
    const hers = async () => {
      const response = await app.request('/api/balances', {}, testBindings)
      const { accounts } = (await response.json()) as { accounts: (Money & { code: string })[] }
      return accounts.find((item) => item.code === 'D:Unreconciled:ARS')?.minor ?? 0
    }
    const hersBefore = await hers()
    const change = async () => [
      ...(await snapshot(carlosUsd)).map((minor, i) => minor - before[i]!),
      (await hers()) - hersBefore,
    ]
    const body = {
      ...(await purchase('usd-carlos-rest-daniela', {
        carlosUsdAccountId: carlosUsd,
        danielaArsAccountId: 'D:Unreconciled:ARS',
      })),
      withdrawnMinor,
    }
    const saved = [-withdrawnMinor, 11, owedArs, 0, withdrawnMinor - 14_501]

    const response = await createTransaction(body)
    expect(response.status).toBe(201)
    expect(await response.json()).toMatchObject({ kind: 'fx', fxRate: '1318.2727' })
    expect(await change()).toEqual(saved)

    expect((await createTransaction(body)).status).toBe(200)
    const changed = { ...body, withdrawnMinor: withdrawnMinor + 1 }
    expect((await createTransaction(changed)).status).toBe(409)
    expect(await change()).toEqual(saved)

    const reversal = await post(`/api/transactions/${body.id}/reverse`, {
      id: crypto.randomUUID(),
      date: body.date,
    })
    expect(reversal.status).toBe(201)
    expect(await change()).toEqual([0, 0, 0, 0, 0])
  })

  const allBalances = async () => {
    const response = await app.request('/api/balances', {}, testBindings)
    return (await response.json()) as unknown
  }
  const variants = {
    'usd-half': { carlosUsdAccountId: carlosUsd, danielaUsdAccountId: danielaUsd },
    'usd-carlos': { carlosUsdAccountId: carlosUsd },
    'usd-daniela': { danielaUsdAccountId: danielaUsd },
    'usd-carlos-rest-daniela': {
      carlosUsdAccountId: carlosUsd,
      danielaArsAccountId: 'D:Unreconciled:ARS',
    },
  }
  type Variant = keyof typeof variants
  const variant = async (preset: Variant) => ({
    ...(await purchase(preset, variants[preset])),
    ...(preset === 'usd-carlos-rest-daniela' ? { withdrawnMinor: 35_001 } : {}),
  })
  const names = Object.keys(variants) as Variant[]

  // Balances, debt and each one's part: all that the API derives from the ledger.
  it.each(names.flatMap((from) => names.map((to) => [from, to] as const)))(
    'leaves %s corrected to %s as if entered right the first time',
    async (from, to) => {
      const right = await variant(to)
      expect((await createTransaction(right)).status).toBe(201)
      const expected = await allBalances()
      const voided = await post(`/api/transactions/${right.id}/reverse`, {
        id: crypto.randomUUID(),
        date: right.date,
      })
      expect(voided.status).toBe(201)

      const wrong = {
        ...(await variant(from)),
        arsMinor: 20_003,
        usdMinor: 13,
        fxRate: '1538.6923',
      }
      expect((await createTransaction(wrong)).status).toBe(201)
      expect(await allBalances()).not.toEqual(expected)
      const body = {
        reversalId: crypto.randomUUID(),
        transaction: { ...right, id: crypto.randomUUID() },
      }
      const response = await replace(wrong.id, body, sisterBindings)

      expect(response.status).toBe(201)
      expect(await response.json()).toMatchObject({
        reversal: { fxRate: '1538.6923', date: wrong.date, reversesId: wrong.id },
        transaction: { kind: 'fx', fxRate: '1318.2727' },
      })
      expect(await allBalances()).toEqual(expected)
    },
  )

  it('replays a corrected purchase, conflicts on a change and refuses it whole', async () => {
    const wrong = await variant('usd-carlos')
    expect((await createTransaction(wrong)).status).toBe(201)
    const counts = await rowCounts()
    const body = {
      reversalId: crypto.randomUUID(),
      transaction: await variant('usd-carlos-rest-daniela'),
    }
    const badRate = { ...body, transaction: { ...body.transaction, fxRate: '1' } }
    expect((await replace(wrong.id, badRate)).status).toBe(400)
    expect(await rowCounts()).toEqual(counts)

    expect((await replace(wrong.id, body)).status).toBe(201)
    const written = await rowCounts()
    expect((await replace(wrong.id, body)).status).toBe(200)
    const changed = { ...body, transaction: { ...body.transaction, withdrawnMinor: 35_003 } }
    expect((await replace(wrong.id, changed)).status).toBe(409)
    expect(await rowCounts()).toEqual(written)
  })

  it('keeps the purchase when its correction fails inside the batch', async () => {
    const wrong = await variant('usd-half')
    expect((await createTransaction(wrong)).status).toBe(201)
    const counts = await rowCounts()
    await env.DB.prepare(
      `CREATE TRIGGER test_forced_failure BEFORE INSERT ON txn
       WHEN NEW.description = 'Forced failure'
       BEGIN SELECT RAISE(ABORT, 'forced failure'); END`,
    ).run()
    try {
      const transaction = { ...(await variant('usd-half')), description: 'Forced failure' }
      const response = await replace(wrong.id, { reversalId: crypto.randomUUID(), transaction })
      expect(response.status).toBe(500)
    } finally {
      await env.DB.prepare('DROP TRIGGER test_forced_failure').run()
    }
    expect(await rowCounts()).toEqual(counts)
  })

  it('refuses to use all the pesos withdrawn', async () => {
    const body = await purchase('usd-carlos-rest-daniela', {
      carlosUsdAccountId: carlosUsd,
      danielaArsAccountId: 'D:Unreconciled:ARS',
    })

    expect((await createTransaction({ ...body, withdrawnMinor: 14_501 })).status).toBe(400)
  })

  it('refuses a new entry on common dollars', async () => {
    const response = await createTransaction({
      id: crypto.randomUUID(),
      date: '2026-12-28',
      description: 'Common dollars',
      preset: 'shared',
      amountMinor: 100,
      currency: 'USD',
      fundingAccountId: await accountId('P:BancoNacion:USD:Shared'),
      categoryAccountId: await accountId('P:Sierra:Water:USD'),
    })

    expect(response.status).toBe(400)
    expect(await response.text()).toContain('one person')
  })
})
