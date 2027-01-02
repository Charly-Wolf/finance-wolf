import { tileName } from '../../components/tileName'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ObligationsScreen from './ObligationsScreen.vue'
import { createI18nInstance } from '../../i18n'

const obligation = {
  id: '00000000-0000-4000-8000-000000000600',
  period: '2026-12',
  dueDate: '2026-12-21',
  expectedMinor: 10_001,
  currency: 'ARS',
  responsible: 'C',
  allocationRule: 'shared',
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

function stubApi(status = 201, items: readonly object[] = [obligation], body: object = {}) {
  const fetchMock = vi.fn((url: string | URL | Request, init?: RequestInit) => {
    void init
    if (String(url).startsWith('/api/obligations?')) return Promise.resolve(Response.json(items))
    if (String(url) === '/api/accounts') return Promise.resolve(Response.json(accounts))
    return Promise.resolve(Response.json(body, { status }))
  })
  vi.stubGlobal('fetch', fetchMock)
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: vi.fn().mockResolvedValue(undefined) },
  })
  return fetchMock
}

function mountView() {
  return mount(ObligationsScreen, {
    attachTo: document.body,
    global: { plugins: [createI18nInstance()] },
  })
}

const row = `[data-testid="open-obligation-${obligation.id}"]`

async function openSheet(items: readonly object[] = [obligation]) {
  const fetchMock = stubApi(201, items)
  const wrapper = mountView()
  await flushPromises()
  await wrapper.get(row).trigger('click')
  await flushPromises()
  return { wrapper, fetchMock }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-19T15:00:00.000Z'))
})

afterEach(() => {
  vi.useRealTimers()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('ObligationsScreen', () => {
  it('shows obligations and copies the private reference', async () => {
    stubApi()
    const wrapper = mountView()
    await flushPromises()

    expect(wrapper.text()).toContain('Facturas')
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

  it('still reloads and confirms when the sheet is closed while the payment is in flight', async () => {
    let finish: (response: Response) => void = () => {}
    const { wrapper, fetchMock } = await openSheet()
    fetchMock.mockImplementationOnce(() => new Promise<Response>((resolve) => (finish = resolve)))
    await wrapper.get('[data-testid="pay-submit"]').trigger('submit')
    await wrapper.get('[role="dialog"]').trigger('keydown', { key: 'Escape' })
    const callsBefore = fetchMock.mock.calls.length

    finish(Response.json({}, { status: 201 }))
    await flushPromises()

    expect(wrapper.get('[role="status"]').text()).toBe('Pago registrado')
    expect(fetchMock.mock.calls.length).toBeGreaterThan(callsBefore)
  })

  it('says when the payment date falls under the opening balances', async () => {
    stubApi(409, [obligation], { error: { code: 'before_cutoff' } })
    const wrapper = mountView()
    await flushPromises()
    await wrapper.get(row).trigger('click')
    await flushPromises()

    await wrapper.get('[data-testid="pay-submit"]').trigger('submit')
    await flushPromises()

    expect(wrapper.get('[role="dialog"] [role="alert"]').text()).toContain('saldos iniciales')
  })

  it('skips and undoes a resolution', async () => {
    const fetchMock = stubApi()
    const wrapper = mountView()
    await flushPromises()

    await wrapper.get(`[data-testid="skip-obligation-${obligation.id}"]`).trigger('click')
    await flushPromises()
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/skip'))).toBe(true)
  })

  it.each(['paid', 'skipped'])('does not reopen the payment of a %s obligation', async (status) => {
    const { wrapper } = await openSheet([
      { ...obligation, status, resolution: { kind: status, transactionId: null } },
    ])
    expect(wrapper.find('[data-testid="pay-submit"]').exists()).toBe(false)
  })

  it('shows days left and the month owner', async () => {
    stubApi(201, [{ ...obligation, status: 'due-soon' }])
    const wrapper = mountView()
    await flushPromises()

    expect(wrapper.get(row).text()).toContain('En 2 días')
    expect(wrapper.get(row).text()).toContain('Vence 21 dic')
    expect(wrapper.get('[data-testid="month-owner"]').text()).toContain('le toca a Carlos')
  })

  it('groups by property and filters only by pending', async () => {
    stubApi(201, [
      obligation,
      {
        ...obligation,
        id: '00000000-0000-4000-8000-000000000608',
        label: 'ARBA',
        property: { code: 'ezeiza', name: 'Ezeiza' },
        status: 'paid',
        resolution: { kind: 'paid', transactionId: null },
      },
    ])
    const wrapper = mountView()
    await flushPromises()
    const filters = wrapper.findAll('.chips button')

    expect(filters.map((button) => button.text())).toEqual(['Todas', 'Pendientes'])
    expect(wrapper.findAll('h3').map((heading) => heading.text())).toEqual([
      'Cabaña Sierra',
      'Ezeiza',
    ])

    await filters[1]?.trigger('click')
    expect(filters[1]?.attributes('aria-pressed')).toBe('true')
    expect(wrapper.text()).not.toContain('ARBA')

    await filters[0]?.trigger('click')
    expect(wrapper.text()).toContain('ARBA')
  })

  it('hides the month owner when responsibility is mixed', async () => {
    stubApi(201, [
      obligation,
      { ...obligation, id: '00000000-0000-4000-8000-000000000609', responsible: 'D' },
    ])
    const wrapper = mountView()
    await flushPromises()
    expect(wrapper.find('[data-testid="month-owner"]').exists()).toBe(false)
  })

  it('opens a dialog prefilled with today and shares in pesos', async () => {
    const { wrapper } = await openSheet()
    const value = (id: string) =>
      wrapper.get<HTMLInputElement>(`[data-testid="${id}"]`).element.value

    expect(value('pay-date')).toBe('2026-12-19')
    expect(value('pay-share-c')).toBe('50,01')
    expect(value('pay-share-d')).toBe('50,00')
    expect(wrapper.get('[role="dialog"]').element.contains(document.activeElement)).toBe(true)
  })

  it('sends shares typed in pesos as minor units', async () => {
    const { wrapper, fetchMock } = await openSheet()
    await wrapper.get('[data-testid="pay-share-c"]').setValue('100,01')
    await wrapper.get('[data-testid="pay-share-d"]').setValue('0')
    await wrapper.get('[data-testid="pay-submit"]').trigger('submit')
    await flushPromises()

    const call = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/pay'))
    expect(JSON.parse(String(call?.[1]?.body)).allocations).toEqual([
      { person: 'C', shareMinor: 10_001 },
      { person: 'D', shareMinor: 0 },
    ])
  })

  it('rejects an unreadable share without calling the API', async () => {
    const { wrapper, fetchMock } = await openSheet()
    await wrapper.get('[data-testid="pay-share-d"]').setValue('abc')
    await wrapper.get('[data-testid="pay-submit"]').trigger('submit')
    await flushPromises()

    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/pay'))).toBe(false)
    expect(wrapper.text()).toContain('No se pudo registrar el pago')
  })

  it('blocks the payment when the interest cannot be read', async () => {
    const { wrapper, fetchMock } = await openSheet()
    await wrapper.get('[data-testid="pay-interest"]').setValue('1.234,50')
    await wrapper.get('[data-testid="pay-submit"]').trigger('submit')
    await flushPromises()

    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/pay'))).toBe(false)
    expect(wrapper.text()).toContain('No se pudo registrar el pago')
  })

  it('closes from the scrim only when the press also started there', async () => {
    const { wrapper } = await openSheet()
    const scrim = wrapper.get('.scrim')

    await wrapper.get('[data-testid="pay-principal"]').trigger('pointerdown')
    await scrim.trigger('click')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(true)

    await scrim.trigger('pointerdown')
    await scrim.trigger('click')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
  })

  it('closes the dialog with Escape and returns focus to the row', async () => {
    const { wrapper } = await openSheet()
    await wrapper.get('[role="dialog"]').trigger('keydown', { key: 'Escape' })
    await flushPromises()

    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    expect(document.activeElement).toBe(wrapper.get(row).element)
  })

  it('shows how the payment changes the debt, and hides it while the form is invalid', async () => {
    const { wrapper } = await openSheet()
    const effect = () => wrapper.find('[data-testid="pay-effect"]')
    expect(effect().text()).toContain('No cambia la deuda')

    await wrapper.get('[data-testid="pay-share-c"]').setValue('100.01')
    expect(effect().exists()).toBe(false)

    await wrapper.get('[data-testid="pay-share-d"]').setValue('0')
    expect(effect().text()).toMatch(/Carlos le debe AR\$\s50,00 más a Daniela/)

    await wrapper.get('[data-testid="pay-share-c"]').setValue('0')
    await wrapper.get('[data-testid="pay-share-d"]').setValue('100.01')
    expect(effect().text()).toMatch(/Daniela le debe AR\$\s50,01 más a Carlos/)
  })

  it('labels each funding account', async () => {
    const funding = labelledCodes.map((code, index) => ({
      id: `00000000-0000-4000-8000-00000000070${index}`,
      code,
      kind: 'asset',
      owner: 'C',
      currency: 'ARS',
      archived: false,
    }))
    const fetchMock = vi.fn((url: string | URL | Request) =>
      Promise.resolve(Response.json(String(url) === '/api/accounts' ? funding : [obligation])),
    )
    vi.stubGlobal('fetch', fetchMock)
    const wrapper = mountView()
    await flushPromises()
    await wrapper.get(row).trigger('click')

    expect(wrapper.findAll('label.option').map(tileName)).toEqual([
      'Cuenta común',
      'Mi Galicia',
      'Mi Mercado Pago',
      'USD de Carlos',
      'Cuenta por conciliar de Carlos',
      'Galicia de Daniela',
      'D:Other:ARS',
      'X:Unknown:ARS',
    ])
  })
})
