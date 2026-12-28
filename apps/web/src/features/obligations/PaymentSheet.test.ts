import type { ObligationListItem } from '@finance-wolf/shared'
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { createI18nInstance } from '../../i18n'
import type { Account } from '../../lib/api'
import PaymentSheet from './PaymentSheet.vue'

const item: ObligationListItem = {
  id: '00000000-0000-4000-8000-000000000600',
  period: '2026-12',
  dueDate: '2026-12-21',
  expectedMinor: 10_001,
  currency: 'ARS',
  responsible: 'C',
  note: null,
  property: { code: 'cabana-sierra', name: 'Cabaña Sierra' },
  biller: { code: 'coopersive', name: 'Coopersive', portalUrl: null },
  label: 'Electricidad',
  reference: null,
  suggestedAllocation: { C: 5_001, D: 5_000 },
  status: 'open',
  resolution: null,
}

const account: Account = {
  id: '00000000-0000-4000-8000-000000000601',
  code: 'P:BancoNacion:ARS',
  kind: 'asset',
  owner: 'P',
  currency: 'ARS',
  archived: false,
}

function mountSheet(failed = false) {
  return mount(PaymentSheet, {
    attachTo: document.body,
    props: { item, accounts: [account], submitting: false, failed },
    global: { plugins: [createI18nInstance()] },
  })
}

describe('PaymentSheet', () => {
  it('emits the payment without calling the API', async () => {
    const wrapper = mountSheet()
    await wrapper.get('form').trigger('submit')

    expect(wrapper.emitted('submit')?.[0]?.[0]).toMatchObject({
      fundingAccountId: account.id,
      amounts: [{ kind: 'principal', amountMinor: 10_001 }],
    })
    wrapper.unmount()
  })

  it('shows an error instead of emitting an invalid payment', async () => {
    const wrapper = mountSheet()
    await wrapper.get('[data-testid="pay-share-d"]').setValue('abc')
    await wrapper.get('form').trigger('submit')

    expect(wrapper.emitted('submit')).toBeUndefined()
    expect(wrapper.find('[role="alert"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('shows the failure reported by the screen and takes focus', () => {
    const wrapper = mountSheet(true)

    expect(wrapper.find('[role="alert"]').exists()).toBe(true)
    expect(document.activeElement).toBe(wrapper.get('[role="dialog"]').element)
    wrapper.unmount()
  })
})
