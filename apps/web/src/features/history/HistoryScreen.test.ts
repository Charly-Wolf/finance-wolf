import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createI18nInstance } from '../../i18n'
import { accounts, entry } from './fixtures'
import { euroDebt } from '../../lib/eurFixtures'
import HistoryScreen from './HistoryScreen.vue'

import { person } from '../../composables/useSession'
function stubApi(reverseStatuses: number[] = [201]) {
  const fetchMock = vi.fn((url: string | URL | Request, init?: RequestInit) => {
    const path = String(url)
    if (path === '/api/accounts') return Promise.resolve(Response.json(accounts))
    if (path === '/api/balances') return Promise.resolve(Response.json(euroDebt))
    if (init?.method === 'POST') {
      return Promise.resolve(Response.json({}, { status: reverseStatuses.shift() ?? 201 }))
    }
    return Promise.resolve(
      Response.json(
        path.includes('from=2026-12-01')
          ? [entry(1), entry(2, { description: 'Old taxi', reversedById: entry(3).id })]
          : [],
      ),
    )
  })
  vi.stubGlobal('fetch', fetchMock)
  const posts = () => fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')
  const lists = () =>
    fetchMock.mock.calls.map(([url]) => String(url)).filter((url) => url.includes('?from='))
  return { posts, lists }
}

async function mountScreen() {
  const wrapper = mount(HistoryScreen, { global: { plugins: [createI18nInstance()] } })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-28T15:00:00Z'))
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('History', () => {
  it('lists the current month and moves between months', async () => {
    const { lists } = stubApi()
    const wrapper = await mountScreen()

    expect(lists()).toEqual(['/api/transactions?from=2026-12-01&to=2026-12-31'])
    expect(wrapper.text()).toContain('Diciembre de 2026')
    expect(wrapper.text()).toContain('Entry 1')
    expect(wrapper.text()).toContain('Mi Galicia')

    await wrapper.get('[data-testid="history-previous"]').trigger('click')
    await flushPromises()
    expect(lists().at(-1)).toBe('/api/transactions?from=2026-11-01&to=2026-11-30')
    expect(wrapper.text()).toContain('No hay movimientos en este mes.')

    await wrapper.get('[data-testid="history-next"]').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('Entry 1')
  })

  it('opens on the month of a movement just saved, and says so', async () => {
    const { lists } = stubApi()
    const wrapper = mount(HistoryScreen, {
      props: { savedMonth: '2026-11' },
      global: { plugins: [createI18nInstance()] },
    })
    await flushPromises()

    expect(lists()).toEqual(['/api/transactions?from=2026-11-01&to=2026-11-30'])
    expect(wrapper.get('[role="status"]').text()).toBe('Movimiento guardado')

    await wrapper.get('[data-testid="history-next"]').trigger('click')
    expect(wrapper.find('[role="status"]').exists()).toBe(false)
  })

  it('puts the amount and the change in debt beside each entry', async () => {
    stubApi()
    const wrapper = await mountScreen()
    const row = wrapper.get('li')

    expect(row.get('.meta').text()).toBe('27 dic · Mi Galicia · 50 / 50')
    expect(row.get('.figures').text().replace(/\s/g, ' ')).toContain('− $ 100,00')
    expect(row.get('.amount').classes()).not.toContain('in')
    expect(row.find('.tile.work svg').exists()).toBe(true)
    expect(row.get('.figures').text().replace(/\s/g, ' ')).toContain('Daniela debe $ 50,00 más')
    expect(row.find('.tag').exists()).toBe(false)
  })

  it('tags bill payments and says nothing when the debt does not change', async () => {
    const payment = entry(1, {
      instanceId: entry(9).id,
      allocations: [
        { currency: 'ARS', person: 'C', shareMinor: 10_000 },
        { currency: 'ARS', person: 'D', shareMinor: 0 },
      ],
    })
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
        Promise.resolve(Response.json(url === '/api/accounts' ? accounts : [payment])),
      ),
    )
    const wrapper = await mountScreen()

    expect(wrapper.get('li .tag').text()).toBe('Factura')
    expect(wrapper.find('li .effect').exists()).toBe(false)
  })

  it('shows the opening as a starting point, with only void', async () => {
    const equity = {
      id: entry(50).id,
      code: 'Equity:Opening:ARS',
      kind: 'equity',
      owner: null,
      currency: 'ARS',
      archived: false,
    }
    const opening = entry(1, {
      kind: 'opening',
      description: 'Saldo inicial',
      postings: [
        { accountId: accounts[0]?.id ?? '', amountMinor: 10_000, currency: 'ARS' },
        { accountId: equity.id, amountMinor: -10_000, currency: 'ARS' },
      ],
      allocations: [
        { currency: 'ARS', person: 'C', shareMinor: -10_000 },
        { currency: 'ARS', person: 'D', shareMinor: 0 },
      ],
    })
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
        Promise.resolve(Response.json(url === '/api/accounts' ? [...accounts, equity] : [opening])),
      ),
    )
    const wrapper = await mountScreen()
    const row = wrapper.get('li')

    expect(row.get('.tag').text()).toBe('Saldo inicial')
    expect(row.get('.meta').text()).toBe('27 dic · Cuenta común')
    // Carlos owns half the pool (5000) and is owed 5000 more, with no "más".
    expect(row.get('.figures').text().replace(/\s/g, ' ')).toContain('Daniela debe $ 50,00')
    expect(row.get('.figures').text()).not.toContain('más')
    expect(row.find('[data-testid^="edit-"]').exists()).toBe(false)
    expect(row.find('[data-testid^="void-"]').exists()).toBe(true)
  })

  it('shows voided entries only on request, without actions', async () => {
    stubApi()
    const wrapper = await mountScreen()

    expect(wrapper.text()).not.toContain('Old taxi')
    await wrapper.get('[data-testid="history-show-voided"]').setValue(true)

    expect(wrapper.text()).toContain('Old taxi')
    expect(wrapper.text()).toContain('Anulado')
    expect(wrapper.find(`[data-testid="void-${entry(2).id}"]`).exists()).toBe(false)
  })

  it('offers euros in the edit form while some are held or owed', async () => {
    stubApi()
    const wrapper = await mountScreen()

    await wrapper.get(`[data-testid="edit-${entry(1).id}"]`).trigger('click')
    await flushPromises()

    expect(wrapper.get('[aria-label="currency"]').text()).toContain('EUR')
  })

  it('voids after confirmation, dated as the original, and reloads', async () => {
    const { posts, lists } = stubApi()
    const wrapper = await mountScreen()

    await wrapper.get(`[data-testid="void-${entry(1).id}"]`).trigger('click')
    expect(posts()).toHaveLength(0)
    await wrapper.get('[role="dialog"]').trigger('submit')
    await flushPromises()

    expect(posts()[0]?.[0]).toBe(`/api/transactions/${entry(1).id}/reverse`)
    expect(JSON.parse(String(posts()[0]?.[1]?.body))).toMatchObject({ date: '2026-12-27' })
    expect(lists()).toHaveLength(2)
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Movimiento anulado')
  })

  it('reuses the reversal ID when retrying', async () => {
    const { posts } = stubApi([500, 201])
    const wrapper = await mountScreen()

    await wrapper.get(`[data-testid="void-${entry(1).id}"]`).trigger('click')
    await wrapper.get('[role="dialog"]').trigger('submit')
    await flushPromises()
    expect(wrapper.text()).toContain('No se pudo anular')

    await wrapper.get('[role="dialog"]').trigger('submit')
    await flushPromises()
    expect(posts()[1]?.[1]?.body).toBe(posts()[0]?.[1]?.body)
  })

  it('cannot be closed while the reversal is being sent', async () => {
    stubApi()
    const wrapper = await mountScreen()

    await wrapper.get(`[data-testid="void-${entry(1).id}"]`).trigger('click')
    await wrapper.get('[role="dialog"]').trigger('submit')
    await wrapper.get('[role="dialog"]').trigger('keydown', { key: 'Escape' })

    expect(wrapper.find('[role="dialog"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="void-cancel"]').attributes('disabled')).toBeDefined()

    await flushPromises()
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
  })

  it('says so when every entry of the month is voided', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
        Promise.resolve(
          Response.json(
            url === '/api/accounts' ? accounts : [entry(1, { reversedById: entry(2).id })],
          ),
        ),
      ),
    )
    const wrapper = await mountScreen()

    expect(wrapper.text()).toContain('Todos los movimientos de este mes están anulados.')
  })

  it('words a settlement as a payment and marks incoming money', async () => {
    const settlement = entry(1, {
      kind: 'settlement',
      postings: [
        { accountId: accounts[0]?.id ?? '', amountMinor: -500, currency: 'ARS' },
        { accountId: accounts[1]?.id ?? '', amountMinor: 500, currency: 'ARS' },
      ],
      allocations: [],
    })
    const income = entry(2, {
      kind: 'income',
      postings: [
        { accountId: accounts[1]?.id ?? '', amountMinor: 100, currency: 'ARS' },
        { accountId: accounts[2]?.id ?? '', amountMinor: -100, currency: 'ARS' },
      ],
      allocations: [
        { currency: 'ARS', person: 'C', shareMinor: -100 },
        { currency: 'ARS', person: 'D', shareMinor: 0 },
      ],
    })
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
        Promise.resolve(Response.json(url === '/api/accounts' ? accounts : [settlement, income])),
      ),
    )
    const wrapper = await mountScreen()
    const text = wrapper.text().replace(/\s/g, ' ')

    expect(text).toContain('Pago de Daniela a Carlos.')
    expect(text).toContain('→ Mi Galicia')
    const amounts = wrapper.findAll('.amount')
    expect(amounts.map((amount) => amount.text().replace(/\s/g, ' '))).toEqual([
      '$ 5,00',
      '+ $ 1,00',
    ])
    expect(amounts.map((amount) => amount.classes('in'))).toEqual([false, true])
  })

  it('reloads and explains when someone else voided it first', async () => {
    const { lists } = stubApi([409])
    const wrapper = await mountScreen()

    await wrapper.get(`[data-testid="void-${entry(1).id}"]`).trigger('click')
    await wrapper.get('[role="dialog"]').trigger('submit')
    await flushPromises()

    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('ya estaba anulado')
    expect(lists()).toHaveLength(2)
  })
})

describe('History editing', () => {
  const open = accounts.map((account) => ({ ...account, archived: false }))

  function stubEdit(
    options: { statuses?: number[]; listed?: unknown[]; known?: unknown[]; code?: string } = {},
  ) {
    const { statuses = [201], listed = [entry(1)], known = open, code } = options
    const fetchMock = vi.fn((url: string | URL | Request, init?: RequestInit) => {
      if (String(url) === '/api/accounts') return Promise.resolve(Response.json(known))
      if (init?.method === 'POST') {
        const status = statuses.shift() ?? 201
        return Promise.resolve(Response.json({ error: { code } }, { status }))
      }
      return Promise.resolve(Response.json(listed))
    })
    vi.stubGlobal('fetch', fetchMock)
    const posts = () => fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')
    const body = (index: number) =>
      JSON.parse(String(posts()[index]?.[1]?.body)) as {
        reversalId: string
        transaction: { id: string }
      }
    const lists = () => fetchMock.mock.calls.filter(([url]) => String(url).includes('?from='))
    return { posts, body, lists }
  }

  async function openSheet() {
    const wrapper = await mountScreen()
    await wrapper.get(`[data-testid="edit-${entry(1).id}"]`).trigger('click')
    const set = (testId: string, value: string) =>
      wrapper.get(`[data-testid="${testId}"]`).setValue(value)
    const save = async () => {
      await wrapper.get('[role="dialog"]').trigger('submit')
      await flushPromises()
    }
    return { wrapper, set, save }
  }

  it('offers editing only for entries quick add can write', async () => {
    stubEdit({
      listed: [
        entry(1),
        entry(2, { instanceId: entry(9).id }),
        entry(3, { kind: 'settlement', ...{ allocations: [] } }),
        entry(4, { reversedById: entry(9).id }),
      ],
    })
    const wrapper = await mountScreen()
    await wrapper.get('[data-testid="history-show-voided"]').setValue(true)

    expect(wrapper.findAll('[data-testid^="edit-"]')).toHaveLength(1)
  })

  it('tags an income and corrects it as an income', async () => {
    const pension = {
      id: '00000000-0000-4000-8000-000000000009',
      code: 'P:Pension',
      kind: 'income',
      owner: null,
      currency: 'ARS',
      archived: false,
    }
    const income = entry(1, {
      kind: 'income',
      postings: [
        { accountId: open[0]!.id, amountMinor: 10_000, currency: 'ARS' },
        { accountId: pension.id, amountMinor: -10_000, currency: 'ARS' },
      ],
      allocations: [
        { currency: 'ARS', person: 'C', shareMinor: -5_000 },
        { currency: 'ARS', person: 'D', shareMinor: -5_000 },
      ],
    })
    const { body } = stubEdit({ listed: [income], known: [...open, pension] })
    const { wrapper, set, save } = await openSheet()
    expect(wrapper.text()).toContain('Ingreso')
    await set('quick-add-amount', '120')
    await save()

    expect(body(0).transaction).toMatchObject({
      preset: 'shared-income',
      amountMinor: 12_000,
      receivingAccountId: open[0]!.id,
      incomeAccountId: pension.id,
    })
  })

  it('replaces the entry with the corrected values', async () => {
    const { posts, body, lists } = stubEdit()
    const { wrapper, set, save } = await openSheet()

    const amount = wrapper.get('[data-testid="quick-add-amount"]').element as HTMLInputElement
    expect(amount.value).toBe('100,00')
    await set('quick-add-amount', '120')
    await save()

    expect(posts()[0]?.[0]).toBe(`/api/transactions/${entry(1).id}/replace`)
    expect(body(0).transaction).toMatchObject({
      preset: 'shared',
      amountMinor: 12_000,
      currency: 'ARS',
      date: '2026-12-27',
      description: 'Entry 1',
      fundingAccountId: open[1]?.id,
      categoryAccountId: open[2]?.id,
    })
    expect(body(0).reversalId).not.toBe(body(0).transaction.id)
    expect(lists()).toHaveLength(2)
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(wrapper.get('[role="status"]').text()).toBe('Movimiento corregido')
  })

  it('writes nothing when nothing changed', async () => {
    const { posts } = stubEdit()
    const { wrapper, save } = await openSheet()
    await save()

    expect(posts()).toHaveLength(0)
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
  })

  it('reuses both IDs on retry, even after reopening, and renews them on a change', async () => {
    const { body } = stubEdit({ statuses: [500, 500, 500] })
    const { wrapper, set, save } = await openSheet()
    await set('quick-add-amount', '120')
    await save()
    expect(wrapper.text()).toContain('No se pudo guardar la corrección')

    await wrapper.get('[data-testid="edit-cancel"]').trigger('click')
    await flushPromises()
    await wrapper.get(`[data-testid="edit-${entry(1).id}"]`).trigger('click')
    await set('quick-add-amount', '120')
    await save()
    expect(body(1)).toEqual(body(0))

    await set('quick-add-amount', '130')
    await save()
    expect(body(2).reversalId).not.toBe(body(0).reversalId)
    expect(body(2).transaction.id).not.toBe(body(0).transaction.id)
  })

  it('says when the new date falls under the opening balances', async () => {
    stubEdit({ statuses: [409], code: 'before_cutoff' })
    const { wrapper, set, save } = await openSheet()
    await set('quick-add-date', '2026-11-30')
    await save()

    expect(wrapper.get('[role="dialog"] [role="alert"]').text()).toContain('saldos iniciales')
    expect(wrapper.text()).not.toContain('ya estaba anulado')
  })

  it('says where the entry went when its month changes', async () => {
    stubEdit()
    const { wrapper, set, save } = await openSheet()
    await set('quick-add-date', '2026-11-30')
    await save()

    expect(wrapper.get('[role="status"]').text()).toBe(
      'Movimiento corregido. Ahora está en noviembre de 2026.',
    )
    expect(wrapper.text()).toContain('Diciembre de 2026')
  })

  it('asks for another account when the original one is archived', async () => {
    const { posts } = stubEdit({ known: accounts })
    const { wrapper, save } = await openSheet()

    expect(wrapper.text()).toContain('está archivada')
    await save()
    expect(posts()).toHaveLength(0)
    expect(wrapper.find('[role="dialog"]').exists()).toBe(true)
  })

  it('reloads and explains when the entry had already changed', async () => {
    const { lists } = stubEdit({ statuses: [409] })
    const { wrapper, set, save } = await openSheet()
    await set('quick-add-amount', '120')
    await save()

    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('ya estaba anulado o corregido')
    expect(lists()).toHaveLength(2)
  })

  it('reloads when a sheet with a failed save is closed, as it may have been written', async () => {
    const { lists } = stubEdit({ statuses: [500] })
    const { wrapper, set, save } = await openSheet()
    await set('quick-add-amount', '120')
    await save()

    await wrapper.get('[data-testid="edit-cancel"]').trigger('click')
    await flushPromises()

    expect(lists()).toHaveLength(2)
  })

  it('ignores the old rows while the list reloads after a save', async () => {
    let lists = 0
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, init?: RequestInit) => {
        if (url === '/api/accounts') return Promise.resolve(Response.json(open))
        if (init?.method === 'POST') return Promise.resolve(Response.json({}, { status: 201 }))
        if (url === '/api/opening') return Promise.resolve(Response.json({ opening: null }))
        lists += 1
        // The reload after the save never answers.
        if (lists > 1) return new Promise<Response>(() => {})
        return Promise.resolve(Response.json([entry(1)]))
      }),
    )
    const { wrapper, set, save } = await openSheet()
    await set('quick-add-amount', '120')
    await save()
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)

    await wrapper.get(`[data-testid="edit-${entry(1).id}"]`).trigger('click')

    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
  })

  it('says what is missing when the form is incomplete', async () => {
    const { posts } = stubEdit()
    const { wrapper, set, save } = await openSheet()
    await set('quick-add-amount', '')
    await save()

    expect(posts()).toHaveLength(0)
    expect(wrapper.get('[role="alert"]').text()).toBe('Completa todos los campos.')
  })

  it('cannot be closed while the correction is being sent', async () => {
    stubEdit()
    const { wrapper, set } = await openSheet()
    await set('quick-add-amount', '120')
    await wrapper.get('[role="dialog"]').trigger('submit')
    await wrapper.get('[role="dialog"]').trigger('keydown', { key: 'Escape' })

    expect(wrapper.find('[role="dialog"]').exists()).toBe(true)
    await flushPromises()
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
  })
})

describe('signed in as Daniela', () => {
  beforeEach(() => {
    person.value = 'D'
  })
  afterEach(() => {
    person.value = undefined
  })
  it('sends her to correct the opening instead of voiding it', async () => {
    const opening = entry(1, { kind: 'opening' })
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
        Promise.resolve(Response.json(url === '/api/accounts' ? accounts : [opening])),
      ),
    )
    const wrapper = await mountScreen()

    expect(wrapper.find(`[data-testid="void-${opening.id}"]`).exists()).toBe(false)
    expect(wrapper.text()).toContain('Para corregirlos, ve a Más → Saldos iniciales.')

    person.value = 'C'
    const asCarlos = await mountScreen()
    expect(asCarlos.find(`[data-testid="void-${opening.id}"]`).exists()).toBe(true)
  })

  it('colours a debt change from her side', async () => {
    stubApi()
    const asDaniela = (await mountScreen()).findAll('.effect').map((e) => e.classes())
    person.value = 'C'
    stubApi()
    const asCarlos = (await mountScreen()).findAll('.effect').map((e) => e.classes())

    const flip = (name: string) => (name === 'up' ? 'down' : name === 'down' ? 'up' : name)
    expect(asCarlos.length).toBeGreaterThan(0)
    expect(asDaniela).toEqual(asCarlos.map((classes) => classes.map(flip)))
    expect(asDaniela).not.toEqual(asCarlos)
  })
})

describe('entries dated before the opening', () => {
  async function row(
    beforeOpening: 'included' | 'forgotten',
    overrides: Parameters<typeof entry>[1] = {},
  ) {
    const listed = entry(1, { beforeOpening, ...overrides })
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
        Promise.resolve(Response.json(url === '/api/accounts' ? accounts : [listed])),
      ),
    )
    return (await mountScreen()).get('li')
  }

  it('only tags an included one, without a debt effect', async () => {
    const included = await row('included')

    expect(included.get('.tag').text()).toBe('Ya incluido')
    expect(included.find('.effect').exists()).toBe(false)
  })

  it('still says who paid whom in an included settlement', async () => {
    const settlement = await row('included', { kind: 'settlement' })

    expect(settlement.text()).toMatch(/Pago de (Carlos a Daniela|Daniela a Carlos)\./)
  })

  it('tags a forgotten one and keeps its effect', async () => {
    const forgotten = await row('forgotten')

    expect(forgotten.get('.tag').text()).toBe('Olvidado')
    expect(forgotten.get('.effect').text()).toContain('debe')
  })
})

describe('editing an entry dated before the opening', () => {
  const live = { id: '00000000-0000-4000-8000-000000000999', date: '2026-12-28' }
  const open = accounts.map((account) => ({ ...account, archived: false }))

  function stubOpening(
    options: {
      openings?: (typeof live | null)[]
      listed?: unknown[]
      statuses?: number[]
      code?: string
    } = {},
  ) {
    const { openings = [live], listed = [entry(1)], statuses = [201] } = options
    const { code = 'not_before_cutoff' } = options
    let reads = 0
    const fetchMock = vi.fn((url: string | URL | Request, init?: RequestInit) => {
      const path = String(url)
      if (path === '/api/accounts') return Promise.resolve(Response.json(open))
      if (path === '/api/opening') {
        const opening = openings[Math.min(reads++, openings.length - 1)]
        return Promise.resolve(Response.json({ opening }))
      }
      if (init?.method === 'POST') {
        const status = statuses.shift() ?? 201
        return Promise.resolve(Response.json({ error: { code } }, { status }))
      }
      return Promise.resolve(Response.json(listed))
    })
    vi.stubGlobal('fetch', fetchMock)
    const posted = () =>
      fetchMock.mock.calls
        .filter(([, init]) => init?.method === 'POST')
        .map(
          ([, init]) =>
            (JSON.parse(String(init?.body)) as { transaction: Record<string, unknown> })
              .transaction,
        )
    const lists = () => fetchMock.mock.calls.filter(([url]) => String(url).includes('?from='))
    return { posted, lists }
  }

  async function edit() {
    const wrapper = await mountScreen()
    await wrapper.get(`[data-testid="edit-${entry(1).id}"]`).trigger('click')
    const set = (testId: string, value: string) =>
      wrapper.get(`[data-testid="${testId}"]`).setValue(value)
    const save = async () => {
      await wrapper.get('[role="dialog"]').trigger('submit')
      await flushPromises()
    }
    const pressed = (option: 'included' | 'forgotten') =>
      wrapper.get(`[data-testid="before-opening-${option}"]`).attributes('aria-pressed')
    return { wrapper, set, save, pressed }
  }

  it('shows the answer the entry had, and keeps it for another date', async () => {
    const { posted } = stubOpening({ listed: [entry(1, { beforeOpening: 'forgotten' })] })
    const { set, save, pressed } = await edit()

    expect(pressed('forgotten')).toBe('true')
    await set('quick-add-date', '2026-12-20')
    expect(pressed('forgotten')).toBe('true')
    await save()

    expect(posted()[0]).toMatchObject({
      date: '2026-12-20',
      beforeOpening: 'forgotten',
      openingId: live.id,
    })
  })

  it('writes nothing when a marked entry is saved unchanged', async () => {
    const { posted } = stubOpening({ listed: [entry(1, { beforeOpening: 'included' })] })
    const { wrapper, save } = await edit()
    await save()

    expect(posted()).toHaveLength(0)
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
  })

  it('saves a changed answer alone', async () => {
    const { posted } = stubOpening({ listed: [entry(1, { beforeOpening: 'included' })] })
    const { wrapper, save } = await edit()
    await wrapper.get('[data-testid="before-opening-forgotten"]').trigger('click')
    await save()

    expect(posted()[0]).toMatchObject({ beforeOpening: 'forgotten', openingId: live.id })
  })

  it('asks when an ordinary entry is moved before the opening', async () => {
    const { posted } = stubOpening({
      openings: [{ ...live, date: '2026-12-20' }],
    })
    const { wrapper, set, save } = await edit()
    expect(wrapper.find('[data-testid="before-opening"]').exists()).toBe(false)

    await set('quick-add-date', '2026-12-19')
    const button = () => wrapper.get('[data-testid="edit-submit"]').attributes('disabled')
    expect(button()).toBeDefined()
    await save()
    expect(posted()).toHaveLength(0)
    expect(wrapper.get('[role="dialog"] [role="alert"]').text()).toBe(
      'Responde si ya estaba incluido en los saldos iniciales.',
    )

    await wrapper.get('[data-testid="before-opening-included"]').trigger('click')
    expect(button()).toBeUndefined()
    await save()
    expect(posted()[0]).toMatchObject({ date: '2026-12-19', beforeOpening: 'included' })
  })

  it('drops the mark when the new date is after the opening', async () => {
    const { posted } = stubOpening({
      openings: [{ ...live, date: '2026-12-27' }],
      listed: [entry(1, { beforeOpening: 'included' })],
    })
    const { set, save } = await edit()
    await set('quick-add-date', '2026-12-28')
    await save()

    expect(posted()[0]).not.toHaveProperty('beforeOpening')
  })

  it('stays open and asks again when the opening changed meanwhile', async () => {
    const next = { id: '00000000-0000-4000-8000-000000000998', date: '2026-12-28' }
    stubOpening({
      openings: [live, next],
      listed: [entry(1, { beforeOpening: 'forgotten' })],
      statuses: [409],
    })
    const { wrapper, set, save, pressed } = await edit()
    await set('quick-add-amount', '120')
    await save()

    expect(pressed('forgotten')).toBe('false')
    expect(wrapper.get('[role="dialog"] [role="alert"]').text()).toContain('cambiaron')
  })

  it('explains why a marked entry cannot be edited without an opening', async () => {
    stubOpening({ openings: [null], listed: [entry(1, { beforeOpening: 'included' })] })
    const row = (await mountScreen()).get('li')

    expect(row.find('[data-testid^="edit-"]').exists()).toBe(false)
    expect(row.find('[data-testid^="void-"]').exists()).toBe(true)
    expect(row.text()).toContain('Para editarlo, carga primero los saldos iniciales.')
  })

  it('reloads the rows when a refused sheet is closed, as their answers may be old', async () => {
    const { lists } = stubOpening({
      listed: [entry(1, { beforeOpening: 'forgotten' })],
      statuses: [409],
    })
    const { wrapper, set, save } = await edit()
    await set('quick-add-amount', '120')
    await save()
    expect(lists()).toHaveLength(1)

    await wrapper.get('[data-testid="edit-cancel"]').trigger('click')
    await flushPromises()

    expect(lists()).toHaveLength(2)
  })

  it('closes and explains when the opening is gone for a marked entry', async () => {
    const { lists } = stubOpening({
      openings: [live, null],
      listed: [entry(1, { beforeOpening: 'included' })],
      statuses: [409],
      code: 'opening_missing',
    })
    const { wrapper, set, save } = await edit()
    await set('quick-add-amount', '120')
    await save()

    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(wrapper.get('[role="status"]').text()).toBe(
      'No se guardó: para editarlo, carga primero los saldos iniciales.',
    )
    expect(lists()).toHaveLength(2)
  })

  it('says to save again when the opening was removed meanwhile', async () => {
    stubOpening({ openings: [live, null], statuses: [409] })
    const { wrapper, set, save } = await edit()
    await set('quick-add-date', '2026-12-20')
    await wrapper.get('[data-testid="before-opening-included"]').trigger('click')
    await save()

    expect(wrapper.get('[role="dialog"] [role="alert"]').text()).toBe(
      'Los saldos iniciales cambiaron. Guarda otra vez.',
    )
  })
})
