import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import PulseScreen from './PulseScreen.vue'
import { person } from '../../composables/useSession'
import { formatMoneyMinor } from '../../lib/money'
import { createI18nInstance } from '../../i18n'

const flags = vi.hoisted(() => ({ bills: true }))
vi.mock('../../lib/features', () => ({
  get BILLS_ENABLED() {
    return flags.bills
  },
}))

const pulse = {
  period: '2026-12',
  month: { total: 3, paid: 1, dueSoon: 1, overdue: 1 },
  balances: {
    provisional: true,
    iou: [
      { currency: 'ARS', minor: 48_320 },
      { currency: 'EUR', minor: 0 },
      { currency: 'USD', minor: 250_000 },
    ],
    pool: [
      { currency: 'ARS', minor: -124_530_000 },
      { currency: 'EUR', minor: 0 },
      { currency: 'USD', minor: 240_000 },
    ],
    people: [
      { person: 'C', currency: 'ARS', minor: 67_097_025, poolMinor: 62_265_025, ownMinor: 0 },
      { person: 'C', currency: 'EUR', minor: 0, poolMinor: 0, ownMinor: 0 },
      { person: 'C', currency: 'USD', minor: 200_000, poolMinor: 0, ownMinor: 200_000 },
      { person: 'D', currency: 'ARS', minor: 57_433_025, poolMinor: 62_265_025, ownMinor: 0 },
      { person: 'D', currency: 'EUR', minor: 0, poolMinor: 0, ownMinor: 0 },
      { person: 'D', currency: 'USD', minor: 150_000, poolMinor: 0, ownMinor: 150_000 },
    ],
  },
  nextDue: [
    {
      id: '00000000-0000-4000-8000-000000000710',
      period: '2026-12',
      dueDate: '2026-12-27',
      expectedMinor: 1_361_349,
      currency: 'ARS',
      responsible: 'C',
      allocationRule: 'shared',
      note: null,
      property: { code: 'sierra', name: 'Sierra' },
      biller: {
        code: 'biller',
        name: 'Biller',
        portalUrl: 'https://example.test/portal',
      },
      label: 'ABL Sierra',
      reference: '12345',
      suggestedAllocation: { C: 680_675, D: 680_674 },
      status: 'overdue',
      resolution: null,
    },
  ],
} as const

// A screen left mounted would answer to the events of the next test.
enableAutoUnmount(afterEach)

// The dollar card starts hidden; these tests read its figures.
beforeEach(() => localStorage.setItem('hide-setting-dollars', '0'))

afterEach(() => {
  flags.bills = true
  vi.unstubAllGlobals()
})

const failedPesos = {
  id: '00000000-0000-4000-8000-000000000801',
  accountId: '00000000-0000-4000-8000-000000000802',
  date: '2026-12-29',
  bankMinor: 0,
  appMinor: 5,
  matchedOn: null,
  part: 'P',
}

/** Each request gets its own answer; without `checks` they cannot be read. */
function stubApi(answer: object, checks?: object[]) {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string | URL | Request) => {
      if (String(url) !== '/api/bank-checks') return Promise.resolve(Response.json(answer))
      return Promise.resolve(checks ? Response.json(checks) : new Response(null, { status: 500 }))
    }),
  )
}

function mountView(checks?: object[]) {
  stubApi(pulse, checks)
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: vi.fn().mockResolvedValue(undefined) },
  })
  return mount(PulseScreen, { global: { plugins: [createI18nInstance()] } })
}

describe('PulseScreen', () => {
  it('shows month status, both balances, and next due items', async () => {
    const wrapper = mountView()
    await flushPromises()

    expect(wrapper.get('[data-testid="pulse-heading"]').text()).toContain('Resumen')
    expect(wrapper.get('[data-testid="pulse-summary"]').text()).toContain('1 / 3 pagadas')
    expect(wrapper.text()).toContain('ABL Sierra')
    expect(wrapper.text()).toContain('Vencida')
    const money = wrapper.get('[data-testid="pulse-money-card"]')
    expect(money.classes()).toContain('area-money')
    const text = money.text()
    expect(text).toContain('Tus dólares')
    expect(text).toContain(formatMoneyMinor(67_097_025, 'ARS', 'es-AR'))
    expect(text).toContain(formatMoneyMinor(200_000, 'USD', 'es-AR'))
    expect(text).toContain('Lo de Daniela')
    expect(text).not.toContain('iniciales')
    const common = money.get('[data-testid="common-total"]').text().replace(/\s/g, ' ')
    expect(common).toContain('Pesos en la cuenta común')
    expect(common).toContain('AR$ 1.245.300,50')
    expect(common).not.toContain('US$')
    expect(text).toContain(formatMoneyMinor(57_433_025, 'ARS', 'es-AR'))
    expect(text).toContain(formatMoneyMinor(150_000, 'USD', 'es-AR'))
    expect(common).toContain('Mitad de la cuenta común')
    // The sum of the other one's part is left to Saldos.
    expect(money.get('[data-testid="pulse-hers"]').text()).not.toContain('Mitad de la cuenta')
    expect(text).not.toContain('Tus euros')
    // The debt has its card on Saldos; here it is only a line of the sum.
    expect(wrapper.text()).not.toContain('entre ustedes')
    expect(common).toContain('Lo que Daniela te debe')
    expect(text).toContain('Provisorio')

    const bills = wrapper.get('[data-testid="pulse-month-card"]')
    expect(bills.classes()).toContain('area-bills')
    expect(wrapper.get('h3.area-bills').text()).toBe('Facturas Sierra')
    expect(bills.text()).toContain('1 por vencer')
    expect(bills.text()).toContain('1 vencidas')
    expect(bills.text()).toContain('ABL Sierra')
    expect(bills.get('[data-testid="pulse-view-all"]').text()).toBe('Ver todas las facturas')
  })

  it('shows a failed bank check on the figures it affects', async () => {
    const wrapper = mountView([failedPesos])
    await flushPromises()
    const flags = (name: string) =>
      wrapper.get(`[data-testid="${name}"]`).findAll('[data-testid="bank-flag"]').length

    expect(flags('common-total')).toBe(1)
    expect(flags('pulse-mine')).toBe(0)
    expect(flags('pulse-hers')).toBe(1)
  })

  it('shows the figures when the checks cannot be read', async () => {
    const wrapper = mountView()
    await flushPromises()

    expect(wrapper.find('[data-testid="common-total"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="bank-flag"]').exists()).toBe(false)
  })

  it('shows the figures while the checks are slow, and keeps a notice it cannot read again', async () => {
    const answers: ((response: Response) => void)[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string | URL | Request) =>
        String(url) === '/api/bank-checks'
          ? new Promise<Response>((resolve) => answers.push(resolve))
          : Promise.resolve(Response.json(pulse)),
      ),
    )
    const wrapper = mount(PulseScreen, { global: { plugins: [createI18nInstance()] } })
    await flushPromises()
    expect(wrapper.find('[data-testid="common-total"]').exists()).toBe(true)

    answers[0]?.(Response.json([failedPesos]))
    await flushPromises()
    expect(wrapper.find('[data-testid="bank-flag"]').exists()).toBe(true)

    document.dispatchEvent(new Event('visibilitychange'))
    await flushPromises()
    expect(answers).toHaveLength(2)
    answers[1]?.(new Response(null, { status: 500 }))
    await flushPromises()
    expect(wrapper.find('[data-testid="bank-flag"]').exists()).toBe(true)
  })

  it('says bills are not available yet, without counts or due items', async () => {
    flags.bills = false
    const wrapper = mountView()
    await flushPromises()

    const bills = wrapper.get('[data-testid="pulse-month-card"]')
    expect(bills.classes()).toContain('area-bills')
    expect(bills.text()).toContain('Todavía no está disponible')
    expect(bills.find('button').exists()).toBe(false)
    expect(wrapper.find('[data-testid="pulse-summary"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('ABL Sierra')
  })

  it('leaves out the status pills that would count nothing', async () => {
    stubApi({ ...pulse, month: { total: 3, paid: 3, dueSoon: 0, overdue: 0 } })
    const wrapper = mount(PulseScreen, { global: { plugins: [createI18nInstance()] } })
    await flushPromises()

    expect(wrapper.text()).not.toContain('por vencer')
    expect(wrapper.text()).not.toContain('vencidas')
  })

  it('opens each part of Cuentas and the list of bills', async () => {
    const wrapper = mountView()
    await flushPromises()

    await wrapper.get('[data-testid="pulse-open-balances"]').trigger('click')
    await wrapper.get('[data-testid="pulse-open-history"]').trigger('click')
    await wrapper.get('[data-testid="pulse-view-all"]').trigger('click')

    expect(wrapper.emitted('open')).toEqual([['balances'], ['history'], ['obligations']])
  })

  it('copies a private reference and opens obligations from a due item', async () => {
    const wrapper = mountView()
    await flushPromises()

    await wrapper.get('[data-testid="pulse-copy-reference"]').trigger('click')
    await wrapper.get('[data-testid="pulse-open-obligations"]').trigger('click')

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('12345')
    expect(wrapper.emitted('open')).toEqual([['obligations']])
  })
})

describe('signed in as Daniela', () => {
  beforeEach(() => {
    person.value = 'D'
  })
  afterEach(() => {
    person.value = undefined
  })
  it('puts her balance first and words the debt from her side', async () => {
    const wrapper = mountView()
    await flushPromises()
    const card = wrapper.get('[data-testid="pulse-money-card"]')
    const text = card.text().replace(/\s+/g, ' ')

    const mine = card.get('[data-testid="pulse-mine"]')
    expect(mine.text()).toContain('1.500,00')
    expect(card.get('[data-testid="my-part"]').text()).toContain('574.330,25')
    expect(mine.classes()).toContain('person-d')
    expect(text).toContain('Lo de Carlos')
    expect(text).not.toContain('iniciales')
    expect(card.get('[data-testid="common-total"]').text()).toContain('1.245.300,50')
    expect(text).toContain('Lo que le debés a Carlos')
    expect(wrapper.text()).not.toContain('Carlos te debe')
  })
})
