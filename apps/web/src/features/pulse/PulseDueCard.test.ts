import type { PulseResponse } from '@finance-wolf/shared'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createI18nInstance } from '../../i18n'
import PulseDueCard from './PulseDueCard.vue'

const item: PulseResponse['nextDue'][number] = {
  id: '00000000-0000-4000-8000-000000000720',
  period: '2026-12',
  dueDate: '2026-12-27',
  expectedMinor: null,
  currency: 'ARS',
  responsible: 'C',
  allocationRule: 'shared',
  note: null,
  property: { code: 'sierra', name: 'Sierra' },
  biller: { code: 'biller', name: 'Biller', portalUrl: null },
  label: 'ABL Sierra',
  reference: '12345',
  suggestedAllocation: null,
  status: 'due-soon',
  resolution: null,
}

function mountCard(items: PulseResponse['nextDue'], writeText = vi.fn()) {
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
  return mount(PulseDueCard, { props: { items }, global: { plugins: [createI18nInstance()] } })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('PulseDueCard', () => {
  it('says when nothing is due', () => {
    const wrapper = mountCard([])

    expect(wrapper.find('li').exists()).toBe(false)
    expect(wrapper.find('p.muted').exists()).toBe(true)
  })

  it('asks the screen to open obligations', async () => {
    const wrapper = mountCard([item])

    await wrapper.get('[data-testid="pulse-view-all"]').trigger('click')
    await wrapper.get('[data-testid="pulse-open-obligations"]').trigger('click')

    expect(wrapper.emitted('open-obligations')).toHaveLength(2)
  })

  it('shows an error when the reference cannot be copied', async () => {
    const wrapper = mountCard([item], vi.fn().mockRejectedValue(new Error('denied')))

    await wrapper.get('[data-testid="pulse-copy-reference"]').trigger('click')
    await flushPromises()

    expect(wrapper.find('p.error').exists()).toBe(true)
  })
})
