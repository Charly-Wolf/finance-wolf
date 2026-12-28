import type { BalancesResponse } from '@finance-wolf/shared'
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { createI18nInstance } from '../../i18n'
import SettlementForm from './SettlementForm.vue'

const accounts: BalancesResponse['accounts'] = [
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
]

function mountForm(failed = false) {
  return mount(SettlementForm, {
    props: { currency: 'ARS', iouMinor: -5_000, accounts, submitting: false, failed },
    global: { plugins: [createI18nInstance()] },
  })
}

describe('SettlementForm', () => {
  it('emits the settlement without calling the API', async () => {
    const wrapper = mountForm()
    await wrapper.get('[data-testid="settlement-date"]').setValue('2026-12-28')
    await wrapper.get('form').trigger('submit')

    expect(wrapper.emitted('submit')?.[0]?.[0]).toEqual({
      amountMinor: 5_000,
      currency: 'ARS',
      date: '2026-12-28',
      carlosAccountId: accounts[0]?.id,
      danielaAccountId: accounts[1]?.id,
      iouMinor: -5_000,
    })
  })

  it('shows the balance left after the payment', async () => {
    const wrapper = mountForm()
    const effect = () => wrapper.find('[data-testid="settlement-effect"]')

    expect(effect().text()).toContain('quedan al día')

    await wrapper.get('input[inputmode="decimal"]').setValue('20')
    expect(effect().text().replace(/\s/g, ' ')).toContain('le debes $ 30,00 a Daniela')

    await wrapper.get('input[inputmode="decimal"]').setValue('50.01')
    expect(effect().exists()).toBe(false)
  })

  it('shows an error instead of emitting more than is owed', async () => {
    const wrapper = mountForm()
    await wrapper.get('input[inputmode="decimal"]').setValue('50.01')
    await wrapper.get('form').trigger('submit')

    expect(wrapper.emitted('submit')).toBeUndefined()
    expect(wrapper.find('.error').exists()).toBe(true)
  })

  it('shows the failure reported by the screen and can be closed', async () => {
    const wrapper = mountForm(true)

    expect(wrapper.find('.error').exists()).toBe(true)
    await wrapper.get('button.close').trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
  })
})
