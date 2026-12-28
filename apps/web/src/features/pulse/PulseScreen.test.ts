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
    expect(wrapper.text()).toContain('USD')
    expect(wrapper.text()).toContain(formatMoneyMinor(-124_530_000, 'ARS', 'es-AR'))
    expect(wrapper.text()).toContain('ABL Sierra')
    expect(wrapper.text()).toContain('Vencida')
    expect(wrapper.get('[data-testid="pulse-month-card"]').classes()).toContain('mockup-card')
    expect(wrapper.findAll('[data-testid="pulse-balance-card"]')).toHaveLength(2)
    expect(wrapper.get('[data-testid="pulse-due-card"]').classes()).toContain('mockup-card')
  })

  it('copies a private reference and opens obligations from a due item', async () => {
    const wrapper = mountView()
    await flushPromises()

    await wrapper.get('[data-testid="pulse-copy-reference"]').trigger('click')
    await wrapper.get('[data-testid="pulse-open-obligations"]').trigger('click')

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('12345')
    expect(wrapper.emitted('open-obligations')).toHaveLength(1)
  })
})
