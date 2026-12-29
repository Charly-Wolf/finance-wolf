import { env } from 'cloudflare:workers'
import { buildOpening, type BalancesResponse, type ListedTransaction } from '@finance-wolf/shared'
import { afterEach, describe, expect, it } from 'vitest'
import { app } from './app'
import { loadLedgerAccounts } from './transactions'

const carlosEmail = 'carlos@example.test'
const danielaEmail = 'daniela@example.test'
const members = JSON.stringify({ [carlosEmail]: 'C', [danielaEmail]: 'D' })
const asCarlos = {
  ...env,
  ENVIRONMENT: 'development',
  DEV_AUTH_EMAIL: carlosEmail,
  MEMBERS: members,
}
const asDaniela = { ...asCarlos, DEV_AUTH_EMAIL: danielaEmail }
type Viewer = typeof asCarlos

const galicia = 7_654_321
const mercadoPago = 1_234_567
const pool = 501
// Neither the hidden amounts, nor their sum, nor their sum with the pool may show.
const secrets = [galicia, mercadoPago, galicia + mercadoPago, galicia + mercadoPago + pool]

async function accountId(code: string): Promise<string> {
  const row = await env.DB.prepare('SELECT id FROM account WHERE code = ?')
    .bind(code)
    .first<{ id: string }>()
  if (!row) throw new Error(`Missing seeded account ${code}`)
  return row.id
}

const post = (path: string, body: unknown, viewer: Viewer) =>
  app.request(
    path,
    { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) },
    viewer,
  )

const get = async <T>(path: string, viewer: Viewer) =>
  (await (await app.request(path, {}, viewer)).json()) as T

async function openingBody() {
  const opening = buildOpening(
    {
      balances: [
        { accountId: await accountId('C:Galicia:ARS'), amountMinor: galicia },
        { accountId: await accountId('C:MercadoPago:ARS'), amountMinor: mercadoPago },
        { accountId: await accountId('P:BancoNacion:ARS'), amountMinor: pool },
      ],
      iou: { ARS: 300 },
      equityAccountIds: { ARS: await accountId('Equity:Opening:ARS') },
    },
    await loadLedgerAccounts(env.DB),
  )
  return {
    id: crypto.randomUUID(),
    date: '2026-06-30',
    kind: 'opening',
    description: 'Opening balances',
    ...opening,
  }
}

async function createOpening() {
  const body = await openingBody()
  expect((await post('/api/transactions', body, asCarlos)).status).toBe(201)
  return body
}

async function expectNothingSecret(response: Response) {
  const text = await response.text()
  for (const secret of secrets) expect(text).not.toContain(String(secret))
  return text
}

async function storedAmounts(id: string): Promise<number[]> {
  const rows = await env.DB.prepare('SELECT amount_minor FROM posting WHERE txn_id = ?')
    .bind(id)
    .all<{ amount_minor: number }>()
  return rows.results.map((row) => row.amount_minor)
}

// Only one opening can be live, so each test voids its own.
afterEach(async () => {
  const transactions = await get<ListedTransaction[]>('/api/transactions', asCarlos)
  for (const { id, kind, date, reversedById } of transactions) {
    if (kind !== 'opening' || reversedById !== null) continue
    await post(`/api/transactions/${id}/reverse`, { id: crypto.randomUUID(), date }, asCarlos)
  }
})

describe('what Daniela gets of the accounts of Carlos', () => {
  it('has no balance for them, and the same totals and debt as Carlos', async () => {
    await createOpening()
    const mine = await get<BalancesResponse>('/api/balances', asCarlos)
    const hers = await get<BalancesResponse>('/api/balances', asDaniela)
    const minorOf = (response: BalancesResponse, code: string) =>
      response.accounts.find((account) => account.code === code)?.minor

    expect(minorOf(hers, 'C:Galicia:ARS')).toBeNull()
    expect(minorOf(hers, 'C:MercadoPago:ARS')).toBeNull()
    expect(minorOf(hers, 'P:BancoNacion:ARS')).toBe(pool)
    expect(minorOf(mine, 'C:Galicia:ARS')).toBe(galicia)
    expect(hers.people).toEqual(mine.people)
    expect(hers.iou).toEqual(mine.iou)
    expect(hers.pool).toEqual(mine.pool)
    await expectNothingSecret(await app.request('/api/balances', {}, asDaniela))
    await expectNothingSecret(await app.request('/api/pulse', {}, asDaniela))
  })

  it('has no trace of them in the listed opening or its reversal', async () => {
    const opening = await createOpening()
    await expectNothingSecret(await app.request('/api/transactions', {}, asDaniela))

    const reversalId = crypto.randomUUID()
    const reversed = await post(
      `/api/transactions/${opening.id}/reverse`,
      { id: reversalId, date: opening.date },
      asCarlos,
    )
    expect(reversed.status).toBe(201)
    await expectNothingSecret(await app.request('/api/transactions', {}, asDaniela))
    // The ledger is reversed in full: only what she is shown is cut.
    expect(await storedAmounts(reversalId)).toContain(-galicia)
  })

  it('has no trace of them when she sends the request again', async () => {
    const opening = await openingBody()
    expect((await post('/api/transactions', opening, asCarlos)).status).toBe(201)
    const replay = await post('/api/transactions', opening, asDaniela)
    expect(replay.status).toBe(200)
    await expectNothingSecret(replay)

    const reversal = { id: crypto.randomUUID(), date: opening.date }
    const path = `/api/transactions/${opening.id}/reverse`
    expect((await post(path, reversal, asCarlos)).status).toBe(201)
    const reversedAgain = await post(path, reversal, asDaniela)
    expect(reversedAgain.status).toBe(200)
    await expectNothingSecret(reversedAgain)
  })

  it('keeps them when she corrects the opening, and shows none', async () => {
    const opening = await createOpening()
    const forgotten = {
      ...(await expense('galicia')),
      date: '2026-06-15',
      beforeOpening: 'forgotten',
      openingId: opening.id,
    }
    expect((await post('/api/transactions', forgotten, asCarlos)).status).toBe(201)
    const request = {
      reversalId: crypto.randomUUID(),
      transaction: await correctionBody('P:BancoNacion:ARS', 700),
    }
    const path = `/api/transactions/${opening.id}/replace`

    const replaced = await post(path, request, asDaniela)
    expect(replaced.status).toBe(201)
    await expectNothingSecret(replaced)
    const again = await post(path, request, asDaniela)
    expect(again.status).toBe(200)
    await expectNothingSecret(again)
    await expectNothingSecret(await app.request('/api/transactions', {}, asDaniela))

    const result = await get<BalancesResponse>('/api/balances', asCarlos)
    const minorOf = (code: string) =>
      result.accounts.find((account) => account.code === code)?.minor
    expect(minorOf('C:Galicia:ARS')).toBe(galicia - 90)
    expect(minorOf('C:MercadoPago:ARS')).toBe(mercadoPago)
    expect(minorOf('P:BancoNacion:ARS')).toBe(700)
    expect(result.iou.find(({ currency }) => currency === 'ARS')?.minor).toBe(400)
  })

  it('refuses a correction of hers that states a balance of his', async () => {
    const opening = await createOpening()
    const replaced = await post(
      `/api/transactions/${opening.id}/replace`,
      { reversalId: crypto.randomUUID(), transaction: await correctionBody('C:Galicia:ARS', 5) },
      asDaniela,
    )

    expect(replaced.status).toBe(400)
    await expectNothingSecret(replaced)
  })

  it('leaves the correction to him when one of his balances fell below zero', async () => {
    const opening = await createOpening()
    const spent = {
      ...(await expense('galicia')),
      preset: 'mine',
      amountMinor: galicia + 1,
      date: '2026-06-15',
      beforeOpening: 'forgotten',
      openingId: opening.id,
    }
    expect((await post('/api/transactions', spent, asCarlos)).status).toBe(201)
    const reversalId = crypto.randomUUID()

    const replaced = await post(
      `/api/transactions/${opening.id}/replace`,
      { reversalId, transaction: await correctionBody('P:BancoNacion:ARS', 700) },
      asDaniela,
    )

    expect(replaced.status).toBe(409)
    expect(await replaced.json()).toMatchObject({ error: { code: 'opening_needs_carlos' } })
    expect(await storedAmounts(reversalId)).toEqual([])
  })

  it('does not let her void the opening', async () => {
    const opening = await createOpening()
    const reversalId = crypto.randomUUID()

    const reversed = await post(
      `/api/transactions/${opening.id}/reverse`,
      { id: reversalId, date: opening.date },
      asDaniela,
    )

    expect(reversed.status).toBe(403)
    expect(await reversed.json()).toMatchObject({ error: { code: 'opening_void_carlos_only' } })
    expect(await storedAmounts(reversalId)).toEqual([])
  })

  it('still shows a payment from one of them, with its amount and effect', async () => {
    const body = await expense('galicia')
    expect((await post('/api/transactions', body, asCarlos)).status).toBe(201)
    const listed = await get<ListedTransaction[]>('/api/transactions', asDaniela)
    const payment = listed.find(({ id }) => id === body.id)

    expect(payment?.postings.map((posting) => posting.amountMinor).sort()).toEqual([-90, 90])
    expect(payment?.allocations.map((allocation) => allocation.shareMinor).sort()).toEqual([45, 45])
  })
})

async function correctionBody(code: string, amountMinor: number) {
  const correction = buildOpening(
    {
      balances: [{ accountId: await accountId(code), amountMinor }],
      iou: { ARS: 400 },
      equityAccountIds: { ARS: await accountId('Equity:Opening:ARS') },
    },
    await loadLedgerAccounts(env.DB),
  )
  return {
    id: crypto.randomUUID(),
    date: '2026-06-30',
    kind: 'opening',
    description: 'Opening balances',
    ...correction,
  }
}

async function expense(from: 'galicia' | 'pool') {
  return {
    id: crypto.randomUUID(),
    date: '2026-07-01',
    description: 'Groceries',
    preset: 'shared',
    amountMinor: 90,
    currency: 'ARS',
    fundingAccountId: await accountId(from === 'galicia' ? 'C:Galicia:ARS' : 'P:BancoNacion:ARS'),
    categoryAccountId: await accountId('P:Sierra:ARBA'),
  }
}
