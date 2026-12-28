import type { ObligationListItem } from '@finance-wolf/shared'
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { createI18nInstance } from '../../i18n'
import ObligationRow from './ObligationRow.vue'

const item: ObligationListItem = {
  id: '00000000-0000-4000-8000-000000000600',
  period: '2026-12',
  dueDate: '2026-12-21',
  expectedMinor: 10_001,
  currency: 'ARS',
  responsible: 'C',
  allocationRule: 'shared',
  note: null,
  property: { code: 'cabana-sierra', name: 'Cabaña Sierra' },
  biller: { code: 'coopersive', name: 'Coopersive', portalUrl: null },
  label: 'Electricidad',
  reference: null,
  suggestedAllocation: null,
  status: 'open',
  resolution: null,
}

function mountRow(status: ObligationListItem['status']) {
  return mount(ObligationRow, {
    props: { item: { ...item, status } },
    global: { plugins: [createI18nInstance()] },
  })
}

const row = `[data-testid="open-obligation-${item.id}"]`
const toggle = `[data-testid="skip-obligation-${item.id}"]`

describe('ObligationRow', () => {
  it('asks to open or skip an unresolved obligation', async () => {
    const wrapper = mountRow('open')
    await wrapper.get(row).trigger('click')
    await wrapper.get(toggle).trigger('click')

    expect(wrapper.emitted('open')).toHaveLength(1)
    expect(wrapper.emitted('skip')).toHaveLength(1)
  })

  it('does not open a paid obligation or offer to skip it', async () => {
    const wrapper = mountRow('paid')
    await wrapper.get(row).trigger('click')

    expect(wrapper.emitted('open')).toBeUndefined()
    expect(wrapper.find(toggle).exists()).toBe(false)
  })

  it('offers to undo a skipped obligation', () => {
    expect(mountRow('skipped').get(toggle).text()).toBe('Deshacer no aplicable')
  })
})
