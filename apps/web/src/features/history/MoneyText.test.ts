import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { formatMoney } from '../../lib/money'
import MoneyText from './MoneyText.vue'

describe('MoneyText', () => {
  it('puts a flag after a dollar amount and keeps the text as it is', () => {
    const text = `−\u00a0${formatMoney(86_014, 'USD')}`
    const wrapper = mount(MoneyText, { props: { text } })

    expect(wrapper.get('.usd').text()).toBe(formatMoney(86_014, 'USD'))
    expect(wrapper.get('.usd').element.lastElementChild?.tagName.toLowerCase()).toBe('svg')
    expect(wrapper.get('.usd svg').attributes('aria-hidden')).toBe('true')
    expect(wrapper.element.textContent).toBe(text)
  })

  it('puts another flag after a peso amount', () => {
    const text = `+\u00a0${formatMoney(100, 'ARS')}`
    const wrapper = mount(MoneyText, { props: { text } })

    expect(wrapper.get('.ars').text()).toBe(formatMoney(100, 'ARS'))
    expect(wrapper.get('.ars').element.lastElementChild?.tagName.toLowerCase()).toBe('svg')
    expect(wrapper.get('.ars svg').attributes('aria-hidden')).toBe('true')
    expect(wrapper.find('.usd').exists()).toBe(false)
    expect(wrapper.element.textContent).toBe(text)
  })
})
