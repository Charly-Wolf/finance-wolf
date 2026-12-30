import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import WhyBalance from './WhyBalance.vue'
import { createI18nInstance } from '../../i18n'

import { person } from '../../composables/useSession'
const id = (value: number) => `00000000-0000-4000-8000-${String(value).padStart(12, '0')}`

const accounts = [
  {
    id: id(2),
    code: 'C:Galicia:ARS',
    kind: 'asset',
    owner: 'C',
    currency: 'ARS',
    archived: false,
  },
  {
    id: id(3),
    code: 'P:Sierra:ARBA',
    kind: 'expense',
    owner: null,
    currency: 'ARS',
    archived: false,
  },
]

const flight = {
  id: id(101),
  date: '2026-12-20',
  kind: 'expense',
  description: 'Vuelo Daniela',
  fxRate: null,
  fxSource: null,
  instanceId: null,
  reversesId: null,
  reversedById: null,
  beforeOpening: null,
  finalized: true,
  createdBy: 'carlos@example.test',
  createdAt: '2026-12-20T12:00:00.000Z',
  postings: [
    { accountId: id(3), amountMinor: 7_500_000, currency: 'ARS' },
    { accountId: id(2), amountMinor: -7_500_000, currency: 'ARS' },
  ],
  allocations: [
    { currency: 'ARS', person: 'C', shareMinor: 0 },
    { currency: 'ARS', person: 'D', shareMinor: 7_500_000 },
  ],
}

const iou = (ars: number) => [{ currency: 'ARS' as const, minor: ars }]

function stubApi(status = 200) {
  const fetchMock = vi.fn((url: string | URL | Request) =>
    Promise.resolve(
      Response.json(String(url) === '/api/accounts' ? accounts : [flight], { status }),
    ),
  )
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

async function mountCard(ars: number) {
  const wrapper = mount(WhyBalance, {
    props: { iou: iou(ars) },
    global: { plugins: [createI18nInstance()] },
  })
  await flushPromises()
  return wrapper
}

const text = (value: { text(): string }) => value.text().replace(/\s+/g, ' ')

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('WhyBalance', () => {
  it('lists the movements, the earlier ones and the total', async () => {
    stubApi()
    const wrapper = await mountCard(4_832_000)

    expect(text(wrapper)).toContain('Por qué esta deuda')
    expect(text(wrapper)).toContain('Vuelo Daniela')
    expect(text(wrapper)).toContain('20 dic · Mi Galicia')
    expect(text(wrapper)).toContain('+ AR$ 75.000,00')
    expect(text(wrapper)).toMatch(/Movimientos anteriores\s*− AR\$ 26\.680,00/)
    expect(text(wrapper)).toMatch(/Daniela te debe\s*AR\$ 48\.320,00/)
    expect(wrapper.get('.total').classes()).toContain('up')
  })

  it('names the initial debt', async () => {
    const opening = { ...flight, id: id(100), kind: 'opening', description: 'Saldo inicial' }
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string | URL | Request) =>
        Promise.resolve(Response.json(String(url) === '/api/accounts' ? accounts : [opening])),
      ),
    )
    const wrapper = await mountCard(7_500_000)

    expect(text(wrapper.get('[data-testid="why-opening"]'))).toMatch(
      /Deuda inicial\s*20 dic\s*\+ AR\$ 75\.000,00/,
    )
    expect(text(wrapper)).not.toContain('Saldo inicial')
    expect(text(wrapper)).not.toContain('Movimientos anteriores')
  })

  it('opens the movements', async () => {
    stubApi()
    const wrapper = await mountCard(7_500_000)

    await wrapper.get('[data-testid="why-history"]').trigger('click')

    expect(wrapper.emitted('history')).toHaveLength(1)
    expect(text(wrapper)).not.toContain('Movimientos anteriores')
  })

  it('shows nothing when there is no debt', async () => {
    stubApi()
    const wrapper = await mountCard(0)

    expect(wrapper.find('article').exists()).toBe(false)
  })

  it('offers a retry when the movements cannot be loaded', async () => {
    stubApi(500)
    const wrapper = await mountCard(7_500_000)

    expect(text(wrapper)).toContain('No se pudo cargar el detalle del saldo')
    stubApi()
    await wrapper.get('[data-testid="why-retry"]').trigger('click')
    await flushPromises()

    expect(text(wrapper)).toContain('Vuelo Daniela')
  })

  it('keeps the old total until the movements behind the new one arrive', async () => {
    stubApi()
    const wrapper = await mountCard(7_500_000)
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>(() => {})),
    )

    await wrapper.setProps({ iou: iou(100) })

    expect(text(wrapper)).toMatch(/Daniela te debe\s*AR\$ 75\.000,00/)
    expect(text(wrapper)).not.toContain('Movimientos anteriores')
  })

  it('does not ask for the movements when there is no debt', async () => {
    const fetchMock = stubApi()
    await mountCard(0)

    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('reloads when the debt changes', async () => {
    const fetchMock = stubApi()
    const wrapper = await mountCard(7_500_000)
    fetchMock.mockClear()

    await wrapper.setProps({ iou: iou(100) })
    await flushPromises()

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(text(wrapper)).toMatch(/Daniela te debe\s*AR\$ 1,00/)
  })
})

describe('signed in as Daniela', () => {
  beforeEach(() => {
    person.value = 'D'
  })
  afterEach(() => {
    person.value = undefined
  })
  it('flips the signs and the total', async () => {
    stubApi()
    const wrapper = await mountCard(7_500_000)

    expect(text(wrapper)).toContain('Le debés a Carlos')
    const amounts = wrapper.findAll('li b')
    expect(amounts.length).toBeGreaterThan(0)
    expect(amounts[0]?.text()).toContain('−')
    expect(amounts[0]?.classes()).toContain('down')
  })
})
