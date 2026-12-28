import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import PulseScreen from './PulseScreen.vue'
import { formatMoneyMinor } from '../../lib/money'
import { createI18nInstance } from '../../i18n'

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
  },
  nextDue: [
    {
      id: '00000000-0000-4000-8000-000000000710',
      period: '2026-12',
      dueDate: '2026-12-27',
      expectedMinor: 1_361_349,
      currency: 'ARS',
      responsible: 'C',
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

afterEach(() => {
  vi.unstubAllGlobals()
})

function mountView() {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(pulse)))
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: vi.fn().mockResolvedValue(undefined) },
  })
  return mount(PulseScreen, { global: { plugins: [createI18nInstance()] } })
}

describe('PulseScreen', () => {
  it('shows month status, reciprocal and pool balances, and next due items', async () => {
    const wrapper = mountView()
    await flushPromises()

    expect(wrapper.get('[data-testid="pulse-heading"]').text()).toContain('Pulso')
    expect(wrapper.get('[data-testid="pulse-summary"]').text()).toContain('1 / 3 pagadas')
    expect(wrapper.text()).toContain('Daniela te debe')
    expect(wrapper.text()).toContain(formatMoneyMinor(250_000, 'USD', 'es-AR'))
    expect(wrapper.text()).toContain(formatMoneyMinor(240_000, 'USD', 'es-AR'))
    expect(wrapper.text()).toContain(formatMoneyMinor(-124_530_000, 'ARS', 'es-AR'))
    expect(wrapper.text()).toContain('ABL Sierra')
    expect(wrapper.text()).toContain('Vencida')
    const money = wrapper.get('[data-testid="pulse-money-card"]')
    expect(money.classes()).toContain('area-money')
    expect(money.text()).toContain('Banco Nación · Daniela')
    expect(money.text()).toContain('EUR · Al día')
    expect(money.text()).toContain('Provisorio')

    const bills = wrapper.get('[data-testid="pulse-month-card"]')
    expect(bills.classes()).toContain('area-bills')
    expect(bills.text()).toContain('1 por vencer')
    expect(bills.text()).toContain('1 vencidas')
    expect(bills.text()).toContain('ABL Sierra')
    expect(bills.get('[data-testid="pulse-view-all"]').text()).toBe('Ver todas las facturas')
  })

  it('leaves out the status pills that would count nothing', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          Response.json({ ...pulse, month: { total: 3, paid: 3, dueSoon: 0, overdue: 0 } }),
        ),
    )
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
