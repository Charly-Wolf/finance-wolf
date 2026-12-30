import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { formatMoney } from '../../lib/money'
import MoneyText from './MoneyText.vue'

describe('MoneyText', () => {
  it('marks the sign of dollars and keeps the text as it is', () => {
    const text = `−\u00a0${formatMoney(86_014, 'USD')}`
    const wrapper = mount(MoneyText, { props: { text } })

    expect(wrapper.get('.usd').text()).toBe('US$')
    expect(wrapper.element.textContent).toBe(text)
  })

  it('leaves pesos unmarked', () => {
    const wrapper = mount(MoneyText, { props: { text: formatMoney(100, 'ARS') } })

    expect(wrapper.find('.usd').exists()).toBe(false)
  })
})
