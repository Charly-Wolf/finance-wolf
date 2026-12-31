import { env } from 'cloudflare:workers'
import {
  buildOpening,
  debtTimeline,
  type ListedTransaction,
  type MovementPage,
} from '@finance-wolf/shared'
import { calculateIouDeltas } from '@finance-wolf/shared'
import { beforeAll, describe, expect, it } from 'vitest'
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

const galicia = 7_654_321

async function accountId(code: string): Promise<string> {
  const row = await env.DB.prepare('SELECT id FROM account WHERE code = ?')
    .bind(code)
    .first<{ id: string }>()
  if (!row) throw new Error(`Missing seeded account ${code}`)
  return row.id
}

async function post(path: string, body: unknown) {
  const response = await app.request(
    path,
    { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) },
    asCarlos,
  )
  expect(response.status).toBe(201)
}

const get = (path: string, viewer = asCarlos) => app.request(path, {}, viewer)

async function page(query = '', viewer = asCarlos): Promise<MovementPage> {
  const response = await get(`/api/movements${query}`, viewer)
  expect(response.status).toBe(200)
  return response.json()
}

/** Every page of a query, one after another. */
async function pages(query = '', viewer = asCarlos): Promise<MovementPage[]> {
  const all = [await page(query, viewer)]
  for (let next = all[0]?.nextCursor; next; next = all.at(-1)?.nextCursor) {
    all.push(await page(`${query || '?'}&cursor=${next}`, viewer))
  }
  return all
}

const listed = async (query = '', viewer = asCarlos) =>
  (await pages(query, viewer)).flatMap(({ movements }) => movements)
const descriptions = async (query: string) =>
  (await listed(query)).map(({ description }) => description)

async function expense(date: string, description: string, category = 'P:Sierra:ARBA') {
  const body = {
    id: crypto.randomUUID(),
    date,
    description,
    preset: 'shared',
    amountMinor: 100,
    currency: 'ARS',
    fundingAccountId: await accountId('C:Galicia:ARS'),
    categoryAccountId: await accountId(category),
  }
  await post('/api/transactions', body)
  return body
}

let voidedId = ''

// 35 expenses of one day, one voided, an income, a transfer and the opening.
beforeAll(async () => {
  const opening = buildOpening(
    {
      balances: [{ accountId: await accountId('C:Galicia:ARS'), amountMinor: galicia }],
      iou: { ARS: 300 },
      equityAccountIds: { ARS: await accountId('Equity:Opening:ARS') },
    },
    await loadLedgerAccounts(env.DB),
  )
  await post('/api/transactions', {
    id: crypto.randomUUID(),
    date: '2025-12-31',
    kind: 'opening',
    description: 'Opening balances',
    ...opening,
  })
  for (let number = 1; number <= 35; number += 1) await expense('2026-03-10', `Gasto ${number}`)
  const voided = await expense('2026-03-11', 'Anulado')
  voidedId = voided.id
  await post(`/api/transactions/${voided.id}/reverse`, {
    id: crypto.randomUUID(),
    date: voided.date,
  })
  const income = await env.DB.prepare(
    "SELECT id FROM account WHERE code LIKE 'P:%' AND income_concept_id IS NOT NULL AND currency = 'ARS'",
  ).first<{ id: string }>()
  await post('/api/transactions', {
    id: crypto.randomUUID(),
    date: '2026-04-01',
    description: 'Alquiler',
    preset: 'shared-income',
    amountMinor: 200,
    currency: 'ARS',
    receivingAccountId: await accountId('P:BancoNacion:ARS'),
    incomeAccountId: income?.id,
  })
  await post('/api/transactions', {
    id: crypto.randomUUID(),
    date: '2026-04-02',
    description: 'Retiro',
    preset: 'pool-to-me',
    amountMinor: 50,
    currency: 'ARS',
    poolAccountId: await accountId('P:BancoNacion:ARS'),
    recipientAccountId: await accountId('C:Galicia:ARS'),
  })
})

describe('GET /api/movements', () => {
  it('gives 30 at a time, newest first, without repeating or skipping', async () => {
    const [first, second, ...rest] = await pages()
    expect(rest).toEqual([])
    expect(first?.movements).toHaveLength(30)
    // 35 expenses, the income, the transfer and the opening: the reversal and the voided do not count.
    expect(second?.movements).toHaveLength(8)
    const all = [...(first?.movements ?? []), ...(second?.movements ?? [])]
    const full: ListedTransaction[] = await (await get('/api/transactions')).json()
    expect(all.map(({ id }) => id)).toEqual(
      full.filter((t) => t.kind !== 'reversal' && t.reversedById === null).map((t) => t.id),
    )
  })

  it('gives on page 2 the debt of the whole ledger, not of the page', async () => {
    const full: ListedTransaction[] = await (await get('/api/transactions')).json()
    const accounts = await loadLedgerAccounts(env.DB, true)
    const deltaOf = (transaction: ListedTransaction) => calculateIouDeltas(transaction, accounts)
    const { before, total } = debtTimeline(full, deltaOf)

    const all = await listed('?voided=1')
    for (const movement of all) {
      expect(movement.debtBefore).toEqual(before.get(movement.id))
      const delta = movement.debtBefore ? deltaOf(movement).ARS : 0
      expect(movement.debtWithout.ARS).toBe(total.ARS - delta)
    }
    // The same when the filter leaves almost everything out.
    const [only] = (await page('?q=gasto+1')).movements
    expect(only?.debtBefore).toEqual(before.get(only?.id ?? ''))
  })

  it('shows the voided ones only when asked, and never a reversal', async () => {
    expect((await listed()).map(({ id }) => id)).not.toContain(voidedId)
    const all = await listed('?voided=1')
    expect(all.map(({ id }) => id)).toContain(voidedId)
    expect(all.map(({ kind }) => kind)).not.toContain('reversal')
  })

  it('filters by period, type, category, concept and description', async () => {
    expect(await descriptions('?period=2026-04')).toEqual(['Retiro', 'Alquiler'])
    expect(await descriptions('?period=2025')).toEqual(['Opening balances'])
    expect(await descriptions('?type=income')).toEqual(['Alquiler'])
    expect(await descriptions('?type=transfer')).toEqual(['Retiro'])
    expect(await descriptions('?type=opening')).toEqual(['Opening balances'])
    expect(await descriptions('?q=ALQUI')).toEqual(['Alquiler'])

    expect(await descriptions('?person=shared&period=2026-04')).toEqual(['Alquiler'])
    expect(await listed('?person=shared')).toHaveLength(36)
    expect(await listed('?person=carlos')).toEqual([])

    const { categories, concepts } = await page()
    expect(await listed(`?type=expense&category=${categories[0]?.id}`)).toHaveLength(35)
    expect(await descriptions(`?type=income&concept=${concepts[0]?.id}`)).toEqual(['Alquiler'])
  })

  it('says what there is to filter by, whatever the filter', async () => {
    const result = await page('?q=nothing+like+this')
    expect(result.movements).toEqual([])
    expect(result.nextCursor).toBeNull()
    expect(result.months).toEqual(['2026-04', '2026-03', '2025-12'])
    expect(result.categories).toHaveLength(1)
    expect(result.concepts).toHaveLength(1)
  })

  it('counts every match of each month, whatever the page (FW-136)', async () => {
    const [first] = await pages('?voided=1')
    expect(first?.counts['2026-03']).toEqual({ expense: 35, income: 0, fx: 0, other: 0 })
    expect(first?.counts['2026-04']).toEqual({ expense: 0, income: 1, fx: 0, other: 1 })
    expect((await page('?type=income')).counts).toEqual({
      '2026-04': { expense: 0, income: 1, fx: 0, other: 0 },
    })
  })

  it.each(['?period=2026-13', '?cursor=x', `?cursor=${crypto.randomUUID()}`, '?from=2026-01-01'])(
    'refuses %s',
    async (query) => {
      expect((await get(`/api/movements${query}`)).status).toBe(400)
    },
  )

  it('has for Daniela no trace of the accounts of Carlos, and the same debt', async () => {
    let text = ''
    for (const hers of await pages('?voided=1', asDaniela)) text += JSON.stringify(hers)
    expect(text).not.toContain(String(galicia))

    const mine = await listed()
    const hers = await listed('', asDaniela)
    expect(
      hers.map(({ id, debtBefore, debtWithout }) => ({ id, debtBefore, debtWithout })),
    ).toEqual(mine.map(({ id, debtBefore, debtWithout }) => ({ id, debtBefore, debtWithout })))
  })
})
