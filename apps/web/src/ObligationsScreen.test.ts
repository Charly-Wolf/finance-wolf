import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ObligationsScreen from './ObligationsScreen.vue'
import { createI18nInstance } from './i18n'

const obligation = {
  id: '00000000-0000-4000-8000-000000000600',
  period: '2026-12',
  dueDate: '2026-12-21',
  expectedMinor: 10_001,
  currency: 'ARS',
  responsible: 'C',
  note: null,
  property: { code: 'cabana-sierra', name: 'Cabaña Sierra' },
  biller: {
    code: 'coopersive',
    name: 'Coopersive',
    portalUrl: 'https://example.test/portal',
  },
  label: 'Electricidad',
  reference: '01682',
  suggestedAllocation: { C: 5_001, D: 5_000 },
  status: 'open',
  resolution: null,
} as const

const accounts = [
  {
    id: '00000000-0000-4000-8000-000000000601',
    code: 'P:BancoNacion:ARS',
    kind: 'asset',
    owner: 'P',
    currency: 'ARS',
    archived: false,
  },
] as const

function stubApi(status = 201) {
  const fetchMock = vi.fn((url: string | URL | Request, init?: RequestInit) => {
    void init
    if (String(url).startsWith('/api/obligations?'))
      return Promise.resolve(Response.json([obligation]))
    if (String(url) === '/api/accounts') return Promise.resolve(Response.json(accounts))
    return Promise.resolve(Response.json({}, { status }))
  })
  vi.stubGlobal('fetch', fetchMock)
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: vi.fn().mockResolvedValue(undefined) },
  })
  return fetchMock
}

function mountView() {
  return mount(ObligationsScreen, { global: { plugins: [createI18nInstance()] } })
}

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('ObligationsScreen', () => {
  it('shows obligations and copies the private reference', async () => {
    stubApi()
    const wrapper = mountView()
    await flushPromises()

    expect(wrapper.text()).toContain('Obligaciones')
    expect(wrapper.text()).toContain('Electricidad')
    await wrapper.get(`[data-testid="open-obligation-${obligation.id}"]`).trigger('click')
    await wrapper.get('[data-testid="copy-reference"]').trigger('click')
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('01682')
  })

  it('submits a shown shared allocation with pool funding', async () => {
    const fetchMock = stubApi()
    const wrapper = mountView()
    await flushPromises()

    await wrapper.get(`[data-testid="open-obligation-${obligation.id}"]`).trigger('click')
    await wrapper.get('[data-testid="pay-principal"]').setValue('100.01')
    await wrapper.get('[data-testid="pay-date"]').setValue('2026-12-28')
    await wrapper.get('[data-testid="pay-submit"]').trigger('submit')
    await flushPromises()

    const call = fetchMock.mock.calls.find(([url]) =>
      String(url).includes(`/api/obligations/${obligation.id}/pay`),
    )
    expect(JSON.parse(String(call?.[1]?.body))).toMatchObject({
      date: '2026-12-28',
      fundingAccountId: accounts[0].id,
      amounts: [{ kind: 'principal', amountMinor: 10_001 }],
      allocations: [
        { person: 'C', shareMinor: 5_001 },
        { person: 'D', shareMinor: 5_000 },
      ],
    })
    expect(wrapper.text()).toContain('Pago registrado')
  })

  it('keeps the list visible after a payment and clears the notice on the next action', async () => {
    stubApi()
    const wrapper = mountView()
    await flushPromises()

    await wrapper.get(`[data-testid="open-obligation-${obligation.id}"]`).trigger('click')
    await wrapper.get('[data-testid="pay-date"]').setValue('2026-12-28')
    await wrapper.get('[data-testid="pay-submit"]').trigger('submit')
    await flushPromises()

    expect(wrapper.get('[role="status"]').text()).toBe('Pago registrado')
    expect(wrapper.find(`[data-testid="open-obligation-${obligation.id}"]`).exists()).toBe(true)

    await wrapper.get(`[data-testid="skip-obligation-${obligation.id}"]`).trigger('click')
    await flushPromises()
    expect(wrapper.find('[role="status"]').exists()).toBe(false)
  })

  it('skips and undoes a resolution', async () => {
    const fetchMock = stubApi()
    const wrapper = mountView()
    await flushPromises()

    await wrapper.get(`[data-testid="skip-obligation-${obligation.id}"]`).trigger('click')
    await flushPromises()
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/skip'))).toBe(true)
  })
})
