import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createI18nInstance } from '../../i18n'
import { accounts, entry } from './fixtures'
import HistoryScreen from './HistoryScreen.vue'

function stubApi(reverseStatuses: number[] = [201]) {
  const fetchMock = vi.fn((url: string | URL | Request, init?: RequestInit) => {
    const path = String(url)
    if (path === '/api/accounts') return Promise.resolve(Response.json(accounts))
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

  it('shows voided entries only on request, without actions', async () => {
    stubApi()
    const wrapper = await mountScreen()

    expect(wrapper.text()).not.toContain('Old taxi')
    await wrapper.get('[data-testid="history-show-voided"]').setValue(true)

    expect(wrapper.text()).toContain('Old taxi')
    expect(wrapper.text()).toContain('Anulado')
    expect(wrapper.find(`[data-testid="void-${entry(2).id}"]`).exists()).toBe(false)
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
