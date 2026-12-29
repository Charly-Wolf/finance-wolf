import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { createI18nInstance } from '../i18n'
import { formatMoney } from '../lib/money'
import PersonTotals from './PersonTotals.vue'

function totals(eur = 0) {
  return mount(PersonTotals, {
    props: { person: 'C', amounts: { ars: 2_712_133, usd: 283_594, eur } },
    global: { plugins: [createI18nInstance()] },
  })
}

describe('PersonTotals', () => {
  it('labels pesos and dollars in the colour of the person', () => {
    const wrapper = totals()

    expect(wrapper.classes()).toContain('person-c')
    expect(wrapper.findAll('.total').map((total) => total.text())).toEqual([
      `Pesos${formatMoney(2_712_133, 'ARS')}`,
      `Dólares${formatMoney(283_594, 'USD')}`,
    ])
  })

  it('adds euros only when there are any', () => {
    expect(totals(500).findAll('.total').at(2)?.text()).toBe(`Euros${formatMoney(500, 'EUR')}`)
  })
})
