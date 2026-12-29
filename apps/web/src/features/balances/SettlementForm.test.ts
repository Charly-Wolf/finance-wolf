import type { BalancesResponse } from '@finance-wolf/shared'
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createI18nInstance } from '../../i18n'
import SettlementForm from './SettlementForm.vue'

import { person } from '../../composables/useSession'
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

  it("preselects Daniela's bank account in dollars and names it", () => {
    const usd = (number: number, code: string, owner: 'C' | 'D') => ({
      id: `00000000-0000-4000-8000-00000000030${number}`,
      code,
      owner,
      currency: 'USD' as const,
      minor: 0,
    })
    const wrapper = mount(SettlementForm, {
      props: {
        currency: 'USD',
        iouMinor: 5_000,
        accounts: [
          usd(4, 'C:BancoNacion:USD:Carlos', 'C'),
          usd(5, 'D:BancoNacion:USD:Daniela', 'D'),
          usd(6, 'D:Unreconciled:USD', 'D'),
        ],
        submitting: false,
        failed: false,
      },
      global: { plugins: [createI18nInstance()] },
    })

    const checked = wrapper
      .findAll('label')
      .filter((label) => label.find('input[type="radio"]:checked').exists())
      .map((label) => label.text())
    expect(checked).toContain('Banco Nación de Daniela')
  })
})

describe('signed in as Daniela', () => {
  beforeEach(() => {
    person.value = 'D'
  })
  afterEach(() => {
    person.value = undefined
  })
  it('says what is left in the second person', async () => {
    const wrapper = mountForm()
    await wrapper.get('input.amount').setValue('20')

    const effect = wrapper.get('[data-testid="settlement-effect"]').text().replace(/\s+/g, ' ')
    expect(effect).toMatch(/Carlos te debe \$ 30,00/)
    expect(wrapper.text()).toContain('Galicia de Carlos')
  })
})
