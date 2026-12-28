import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import BalancesScreen from './BalancesScreen.vue'
import { createI18nInstance } from '../../i18n'

const balances = {
  provisional: true,
  iou: [
    { currency: 'ARS', minor: 4_832_000 },
    { currency: 'USD', minor: 0 },
    { currency: 'EUR', minor: -250 },
  ],
  pool: [
    { currency: 'ARS', minor: 124_530_050 },
    { currency: 'USD', minor: 240_000 },
    { currency: 'EUR', minor: 0 },
  ],
  accounts: [
    {
      id: '00000000-0000-4000-8000-000000000301',
      code: 'P:BancoNacion:ARS',
      owner: 'P',
      currency: 'ARS',
      minor: 124_530_050,
    },
    {
      id: '00000000-0000-4000-8000-000000000302',
      code: 'C:Galicia:ARS',
      owner: 'C',
      currency: 'ARS',
      minor: 100,
    },
    {
      id: '00000000-0000-4000-8000-000000000303',
      code: 'D:Unreconciled:ARS',
      owner: 'D',
      currency: 'ARS',
      minor: -100,
    },
  ],
} as const

const labelledCodes = [
  'C:Galicia:ARS',
  'C:MercadoPago:ARS',
  'C:BancoNacion:ARS',
  'C:Unreconciled:ARS',
  'P:BancoNacion:ARS',
  'D:Unreconciled:ARS',
  'D:Other:ARS',
  'X:Unknown:ARS',
]

function stubApi(postStatus = 201, postBody: object = {}) {
  const fetchMock = vi.fn((url: string | URL | Request, init?: RequestInit) => {
    void init
    if (String(url) === '/api/balances') return Promise.resolve(Response.json(balances))
    // The explanation of the balance lists the accounts and every entry.
    if (!init?.method) return Promise.resolve(Response.json([]))
    return Promise.resolve(Response.json(postBody, { status: postStatus }))
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function mountView() {
  return mount(BalancesScreen, { global: { plugins: [createI18nInstance()] } })
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('Balances', () => {
  it('shows provisional IOU, pool, and account balances in Spanish', async () => {
    stubApi()
    const wrapper = mountView()
    await flushPromises()

    expect(wrapper.text()).toContain('Provisorio')
    expect(wrapper.text()).toContain('Daniela te debe')
    expect(wrapper.text().replace(/\s/g, ' ')).toContain('$ 48.320,00')
    expect(wrapper.text().replace(/\s/g, ' ')).toContain('$ 1.245.300,50')
    expect(wrapper.text()).toContain('Cuenta por conciliar de Daniela')
  })

  it('shows ARS as the main balance and the other currencies compactly', async () => {
    stubApi()
    const wrapper = mountView()
    await flushPromises()

    expect(wrapper.get('[data-testid="balance-main"]').text().replace(/\s/g, ' ')).toContain(
      '$ 48.320,00',
    )
    expect(wrapper.text()).toContain('USD · Al día')
    expect(wrapper.find('[data-testid="balance-settle-USD"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="balance-settle-EUR"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('Banco Nación · titular Daniela')
  })

  it('records a settlement from Daniela to Carlos with the displayed IOU', async () => {
    const fetchMock = stubApi()
    const wrapper = mountView()
    await flushPromises()

    await wrapper.get('[data-testid="balance-settle-ARS"]').trigger('click')
    await wrapper.get('[data-testid="settlement-date"]').setValue('2026-12-28')
    await wrapper.get('[data-testid="settlement-submit"]').trigger('submit')
    await flushPromises()

    const post = fetchMock.mock.calls.find(
      ([url, init]) => String(url) === '/api/transactions' && init?.method === 'POST',
    )
    expect(JSON.parse(String(post?.[1]?.body))).toMatchObject({
      preset: 'settlement',
      amountMinor: 4_832_000,
      currency: 'ARS',
      fromAccountId: '00000000-0000-4000-8000-000000000303',
      toAccountId: '00000000-0000-4000-8000-000000000302',
    })
    expect(wrapper.text()).toContain('Pago registrado')
  })

  it('says when the settlement date falls under the opening balances', async () => {
    stubApi(409, { error: { code: 'before_cutoff' } })
    const wrapper = mountView()
    await flushPromises()

    await wrapper.get('[data-testid="balance-settle-ARS"]').trigger('click')
    await wrapper.get('[data-testid="settlement-submit"]').trigger('submit')
    await flushPromises()

    expect(wrapper.get('[role="dialog"] [role="alert"]').text()).toContain('saldos iniciales')
  })

  it('defaults the settlement date to today in Buenos Aires', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-29T01:00:00Z'))
    stubApi()
    const wrapper = mountView()
    await flushPromises()

    await wrapper.get('[data-testid="balance-settle-ARS"]').trigger('click')

    const date = wrapper.get('[data-testid="settlement-date"]').element as HTMLInputElement
    expect(date.value).toBe('2026-12-28')
  })

  it('shows an explicit load error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))

    const wrapper = mountView()
    await flushPromises()

    expect(wrapper.text()).toContain('No se pudieron cargar los saldos')
  })

  it('labels each account', async () => {
    const labelled = labelledCodes.map((code, index) => ({
      id: `00000000-0000-4000-8000-00000000070${index}`,
      code,
      owner: 'C',
      currency: 'ARS',
      minor: 0,
    }))
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(Response.json({ ...balances, accounts: labelled })),
    )
    const wrapper = mountView()
    await flushPromises()

    const rows = wrapper.findAll('article.card').at(-1)?.findAll('.balance-row span')
    expect(rows?.map((row) => row.text())).toEqual([
      'Mi Galicia',
      'Mi Mercado Pago',
      'Mi Banco Nación',
      'Cuenta por conciliar de Carlos',
      'Cuenta común',
      'Cuenta por conciliar de Daniela',
      'D:Other:ARS',
      'X:Unknown:ARS',
    ])
  })
})
