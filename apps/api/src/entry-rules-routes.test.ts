import { buildOpening, todayInBuenosAires } from '@finance-wolf/shared'
import { env } from 'cloudflare:workers'
import { describe, expect, it } from 'vitest'
import { app } from './app'
import { loadLedgerAccounts, writeTransaction } from './transactions'

const actorEmail = 'carlos@example.test'
const testBindings = {
  ...env,
  ENVIRONMENT: 'development',
  DEV_AUTH_EMAIL: actorEmail,
  MEMBERS: JSON.stringify({ [actorEmail]: 'C' }),
}
const later = '2099-01-01'

async function accountId(code: string): Promise<string> {
  const row = await env.DB.prepare('SELECT id FROM account WHERE code = ?')
    .bind(code)
    .first<{ id: string }>()
  if (!row) throw new Error(`Missing seeded account ${code}`)
  return row.id
}

async function post(path: string, body: unknown) {
  return app.request(
    path,
    { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) },
    testBindings,
  )
}

async function expense(change: Record<string, unknown> = {}) {
  return {
    id: crypto.randomUUID(),
    date: todayInBuenosAires(),
    description: 'Water',
    preset: 'shared',
    amountMinor: 100,
    currency: 'ARS',
    fundingAccountId: await accountId('P:BancoNacion:ARS'),
    categoryAccountId: await accountId('P:Sierra:Water'),
    ...change,
  }
}

async function errorOf(response: Response) {
  const body = (await response.json()) as { error: { code: string; message: string } }
  return { status: response.status, ...body.error }
}

async function opening(date: string) {
  const accounts = await loadLedgerAccounts(env.DB)
  return {
    id: crypto.randomUUID(),
    date,
    kind: 'opening',
    description: 'Opening',
    ...buildOpening(
      {
        balances: [{ accountId: await accountId('P:BancoNacion:ARS'), amountMinor: 1000 }],
        iou: {},
        equityAccountIds: { ARS: await accountId('Equity:Opening:ARS') },
      },
      accounts,
    ),
  }
}

describe('presets', () => {
  it('refuses a negative amount', async () => {
    const response = await post('/api/transactions', await expense({ amountMinor: -100 }))
    expect(await errorOf(response)).toMatchObject({
      status: 400,
      message: 'Amounts must be greater than zero',
    })
  })

  it('refuses a rate that does not match the dollars bought', async () => {
    const response = await post('/api/transactions', {
      id: crypto.randomUUID(),
      date: todayInBuenosAires(),
      description: 'Dollars',
      preset: 'usd-carlos',
      arsMinor: 140_000,
      usdMinor: 100,
      poolArsAccountId: await accountId('P:BancoNacion:ARS'),
      carlosUsdAccountId: await accountId('C:BancoNacion:USD:Carlos'),
      fxArsAccountId: await accountId('FX:ARS'),
      fxUsdAccountId: await accountId('FX:USD'),
      fxRate: '1500',
      fxSource: 'Banco Nación',
    })
    expect(await errorOf(response)).toMatchObject({
      status: 400,
      message: 'The FX rate does not match the amounts',
    })
  })

  it('refuses income that does not belong to both', async () => {
    const response = await post('/api/transactions', {
      id: crypto.randomUUID(),
      date: todayInBuenosAires(),
      description: 'Rent',
      preset: 'shared-income',
      amountMinor: 100,
      currency: 'ARS',
      receivingAccountId: await accountId('P:BancoNacion:ARS'),
      incomeAccountId: await accountId('C:Rent-Apartment'),
    })
    expect(await errorOf(response)).toMatchObject({
      status: 400,
      message: 'The accounts do not match the preset',
    })
  })
})

describe('postings sent by hand', () => {
  it('are refused for anything but an opening', async () => {
    const { amountMinor, fundingAccountId, categoryAccountId, id, date, description } =
      await expense()
    const response = await post('/api/transactions', {
      id,
      date,
      description,
      kind: 'expense',
      postings: [
        { accountId: categoryAccountId, amountMinor, currency: 'ARS' },
        { accountId: fundingAccountId, amountMinor: -amountMinor, currency: 'ARS' },
      ],
      allocations: [
        { currency: 'ARS', person: 'C', shareMinor: 50 },
        { currency: 'ARS', person: 'D', shareMinor: 50 },
      ],
    })
    expect(response.status).toBe(400)
  })

  it('are refused for an opening that buildOpening would not make', async () => {
    const body = await opening('2000-01-01')
    const equity = await accountId('P:Sierra:Water')
    const response = await post('/api/transactions', {
      ...body,
      postings: body.postings.map((posting) =>
        posting.amountMinor < 0 ? { ...posting, accountId: equity } : posting,
      ),
    })
    expect(await errorOf(response)).toMatchObject({
      status: 400,
      message: 'The opening is not the one its balances and debt make',
    })
  })
})

describe('dates after today', () => {
  const message = 'The date cannot be after today'

  it('are refused for a new entry and for a correction', async () => {
    const created = await post('/api/transactions', await expense({ date: later }))
    expect(await errorOf(created)).toMatchObject({ status: 400, message })

    const original = await expense()
    expect((await post('/api/transactions', original)).status).toBe(201)
    const replaced = await post(`/api/transactions/${original.id}/replace`, {
      reversalId: crypto.randomUUID(),
      transaction: await expense({ date: later }),
    })
    expect(await errorOf(replaced)).toMatchObject({ status: 400, message })

    const reversed = await post(`/api/transactions/${original.id}/reverse`, {
      id: crypto.randomUUID(),
      date: later,
    })
    expect(await errorOf(reversed)).toMatchObject({ status: 400, message })
  })

  it('can still be voided when the entry already has one', async () => {
    const id = crypto.randomUUID()
    await writeTransaction(env.DB, {
      id,
      date: later,
      kind: 'expense',
      description: 'Written before the rule',
      requestHash: 'old',
      createdBy: actorEmail,
      createdAt: new Date().toISOString(),
      transaction: {
        postings: [
          { accountId: await accountId('P:Sierra:Water'), amountMinor: 100, currency: 'ARS' },
          { accountId: await accountId('P:BancoNacion:ARS'), amountMinor: -100, currency: 'ARS' },
        ],
        allocations: [
          { currency: 'ARS', person: 'C', shareMinor: 50 },
          { currency: 'ARS', person: 'D', shareMinor: 50 },
        ],
      },
      auditAction: 'transaction.created',
      auditData: {},
    })
    const response = await post(`/api/transactions/${id}/reverse`, {
      id: crypto.randomUUID(),
      date: later,
    })
    expect(response.status).toBe(201)
  })
})

describe('a voided opening', () => {
  it('cannot be brought back by reversing its reversal', async () => {
    const body = await opening('2000-01-01')
    expect((await post('/api/transactions', body)).status).toBe(201)
    const reversalId = crypto.randomUUID()
    const voided = await post(`/api/transactions/${body.id}/reverse`, {
      id: reversalId,
      date: '2000-01-01',
    })
    expect(voided.status).toBe(201)

    const revived = await post(`/api/transactions/${reversalId}/reverse`, {
      id: crypto.randomUUID(),
      date: '2000-01-01',
    })
    expect(await errorOf(revived)).toMatchObject({ status: 409, code: 'conflict' })
  })
})
